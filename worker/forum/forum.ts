/**
 * The forum's one object, in the shared data Worker (src/lib/core/forum/forum.ts): every post
 * and reply, kept by account id with the username and icon they were written under, so showing a
 * page asks nobody else's object. No answer carries an account id. Who may do what is decided in
 * routes.ts, but for whose words they are, which is checked here.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	inReadingOrder,
	MAX_POST_REPLIES,
	POSTS_A_DAY,
	POSTS_A_PAGE,
	REPLIES_A_DAY,
	REPORTS_TO_HIDE,
	FORUM_RULES_AT,
	type ForumBoard,
	type ForumList,
	type ForumListRequest,
	type ForumPlace,
	type ForumPost,
	type ForumPostRequest,
	type ForumReply,
	type ForumThread,
	type ForumWords,
	type ForumWriter,
	type RequestAsk,
	type RequestStatus
} from '../../src/lib/core/forum/forum.ts';

import { like } from '../requests.ts';
import { ASIDE_TABLE, bringBack, dropAside, keepAside } from '../set-aside.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

const TABLES = `
	CREATE TABLE IF NOT EXISTS post (
		n INTEGER PRIMARY KEY AUTOINCREMENT,
		account TEXT,
		username TEXT,
		icon TEXT,
		board TEXT NOT NULL,
		game TEXT,
		title TEXT NOT NULL,
		text TEXT NOT NULL,
		links INTEGER NOT NULL,
		at INTEGER NOT NULL,
		edited_at INTEGER,
		last_at INTEGER NOT NULL,
		pinned INTEGER NOT NULL DEFAULT 0,
		closed INTEGER NOT NULL DEFAULT 0,
		settled TEXT
	);
	CREATE INDEX IF NOT EXISTS post_order ON post (pinned DESC, last_at DESC);
	CREATE INDEX IF NOT EXISTS post_account ON post (account, at);
	CREATE TABLE IF NOT EXISTS reply (
		id TEXT PRIMARY KEY,
		post INTEGER NOT NULL,
		under TEXT,
		account TEXT,
		username TEXT,
		icon TEXT,
		text TEXT NOT NULL,
		links INTEGER NOT NULL,
		at INTEGER NOT NULL,
		edited_at INTEGER
	);
	CREATE INDEX IF NOT EXISTS reply_post ON reply (post, at);
	CREATE INDEX IF NOT EXISTS reply_account ON reply (account, at);
	-- Which version of the rules each account accepted, by its time.
	CREATE TABLE IF NOT EXISTS accepted (account TEXT PRIMARY KEY, rules INTEGER NOT NULL);
	-- Who reported what since an admin last looked at it; an empty reply is the post itself.
	CREATE TABLE IF NOT EXISTS flagged (
		post INTEGER NOT NULL,
		reply TEXT NOT NULL,
		account TEXT NOT NULL,
		PRIMARY KEY (post, reply, account)
	);
`;

/** Someone writing: their account, how they are shown, and whether their addresses are links. */
export interface Writing extends ForumWriter {
	account: string;
	links: boolean;
}

/** Whoever is asking, and what they don't see. */
export interface ForumReader {
	account: string;
	/** The accounts they blocked, and those that blocked them: neither sees the other. */
	blocked: string[];
	/** Sees what reports hid, whoever wrote it. */
	admin: boolean;
}

/** Why something wasn't written. */
export type ForumRefusal = 'gone' | 'hidden' | 'closed' | 'full' | 'limit' | 'rules';

/** What an account wrote, for its own copy of its data (account/export.ts). */
export interface ForumWritten {
	posts: {
		n: number;
		board: string;
		game: string | null;
		title: string;
		text: string;
		at: number;
	}[];
	replies: { post: number; text: string; at: number }[];
}

type Row = Record<string, SqlStorageValue>;

interface WordsRow extends Row {
	/** Null, with no name and no words, once deleted while others' replies stay. */
	account: string | null;
	username: string | null;
	icon: string | null;
	text: string;
	links: number;
	at: number;
	edited_at: number | null;
	/**
	 * `hidden` once `REPORTS_TO_HIDE` people reported it, `kept` once an admin put it back, which
	 * more reports of the same words don't undo.
	 */
	review: 'hidden' | 'kept' | null;
}

interface PostRow extends WordsRow {
	n: number;
	board: ForumBoard;
	game: string | null;
	title: string;
	last_at: number;
	pinned: number;
	closed: number;
	settled: string | null;
	replies: number;
	/** On App requests: what it asks for, and how far it is. */
	ask: RequestAsk | null;
	status: RequestStatus | null;
}

interface ReplyRow extends WordsRow {
	id: string;
	post: number;
	under: string | null;
}

const COUNT_REPLIES =
	"(SELECT COUNT(*) FROM reply WHERE reply.post = post.n AND reply.account IS NOT NULL AND reply.review IS NOT 'hidden')";

/**
 * When a post was last written in, as it stood at a time: `last_at`, unless someone replied since.
 * A post from after that time has none.
 */
const LAST_AS_OF = `CASE WHEN last_at <= ? THEN last_at
	ELSE COALESCE((SELECT MAX(at) FROM reply WHERE reply.post = post.n AND reply.at <= ?), post.at) END`;

const writerOf = (row: WordsRow): ForumWriter | undefined =>
	row.username === null ? undefined : { username: row.username, icon: row.icon };

function toPost(row: PostRow): ForumPost {
	const writer = writerOf(row);
	return {
		n: row.n,
		board: row.board,
		...(row.game !== null && { game: row.game }),
		title: row.title,
		...(writer && { writer }),
		at: row.at,
		lastAt: row.last_at,
		replies: row.replies,
		pinned: row.pinned === 1,
		closed: row.closed === 1,
		settled: row.settled !== null,
		...(row.review === 'hidden' && { hidden: true }),
		...(row.ask !== null && { request: { ask: row.ask, status: row.status ?? 'new' } })
	};
}

/** Whether `reader` may see someone's words: not one side of a block, and not what is hidden. */
function shows(row: WordsRow, reader: ForumReader): boolean {
	if (row.review === 'hidden') return reader.admin || row.account === reader.account;
	return !reader.blocked.includes(row.account ?? '');
}

function toWords(row: WordsRow, reader: ForumReader): ForumWords {
	const writer = shows(row, reader) ? writerOf(row) : undefined;
	return {
		...(writer && { writer }),
		text: writer ? row.text : '',
		at: row.at,
		...(row.edited_at !== null && writer && { editedAt: row.edited_at }),
		links: row.links === 1,
		mine: row.account === reader.account,
		...(row.review === 'hidden' && { hidden: true })
	};
}

/** Hidden words stay hidden once edited; ones an admin put back can be reported again. */
const REVIEW_OF_NEW_WORDS = "CASE review WHEN 'kept' THEN NULL ELSE review END";

export class Forum extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec(TABLES + ASIDE_TABLE);
		for (const table of ['post', 'reply']) {
			const columns = this.sql.exec<{ name: string }>(`PRAGMA table_info(${table})`).toArray();
			if (columns.some(({ name }) => name === 'review')) continue;
			this.sql.exec(`ALTER TABLE ${table} ADD COLUMN review TEXT`);
		}
		const columns = this.sql.exec<{ name: string }>('PRAGMA table_info(post)').toArray();
		if (!columns.some(({ name }) => name === 'ask')) {
			this.sql.exec('ALTER TABLE post ADD COLUMN ask TEXT');
			this.sql.exec('ALTER TABLE post ADD COLUMN status TEXT');
		}
	}

	/** A page of the list; `all` before it as well, for joining it with what is kept elsewhere. */
	async list(asked: ForumListRequest, reader: ForumReader, all = false): Promise<ForumList> {
		const now = Date.now();
		// Only a later page is held to an earlier time: the first shows what is new.
		const held = !all && asked.page > 1 && asked.asOf !== undefined;
		const asOf = held ? Math.min(asked.asOf!, now) : now;
		const words = asked.search?.split(/\s+/).map(like) ?? [];
		const onlyHidden = reader.admin && asked.hidden;
		const where = [
			// Hidden words reach every admin, whoever they blocked.
			onlyHidden
				? `(review = 'hidden' OR EXISTS
					(SELECT 1 FROM reply WHERE reply.post = post.n AND reply.review = 'hidden'))`
				: `(account IS NULL OR account NOT IN (SELECT value FROM json_each(?)))
					AND (review IS NOT 'hidden' OR account = ? OR ?)`,
			...(asked.board ? ['board = ?'] : []),
			...(asked.game ? ['game = ?'] : []),
			...(asked.status ? ['status = ?'] : []),
			...(asked.mine ? ['account = ?'] : []),
			...(held ? ['at <= ?'] : []),
			...words.map(() => `(title LIKE ? ESCAPE '\\' OR text LIKE ? ESCAPE '\\')`)
		].join(' AND ');
		const values = [
			...(onlyHidden ? [] : [JSON.stringify(reader.blocked), reader.account, reader.admin ? 1 : 0]),
			...(asked.board ? [asked.board] : []),
			...(asked.game ? [asked.game] : []),
			...(asked.status ? [asked.status] : []),
			...(asked.mine ? [reader.account] : []),
			...(held ? [asOf] : []),
			...words.flatMap((word) => [word, word])
		];
		const count = this.sql
			.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM post WHERE ${where}`, ...values)
			.one().n;
		const pages = Math.max(1, Math.ceil(count / POSTS_A_PAGE));
		const page = Math.min(asked.page, pages);
		// The page's own posts first: replies counted for every post before it made a late page slow.
		const posts = this.sql
			.exec<PostRow>(
				`WITH shown AS MATERIALIZED (
					SELECT *, ${held ? LAST_AS_OF : 'last_at'} AS order_at FROM post WHERE ${where}
						ORDER BY pinned DESC, order_at DESC, n DESC LIMIT ? OFFSET ?)
					SELECT *, ${COUNT_REPLIES} AS replies FROM shown AS post
						ORDER BY pinned DESC, order_at DESC, n DESC`,
				...(held ? [asOf, asOf] : []),
				...values,
				all ? asked.page * POSTS_A_PAGE : POSTS_A_PAGE,
				all ? 0 : (page - 1) * POSTS_A_PAGE
			)
			.toArray()
			.map(toPost);
		return { posts, page, pages, count, asOf, accepted: this.hasAccepted(reader.account) };
	}

	/** A post with its replies; undefined when it is gone, or by someone kept apart from the reader. */
	async thread(n: number, reader: ForumReader): Promise<ForumThread | undefined> {
		const row = this.post(n);
		if (!row || !(shows(row, reader) || (reader.admin && this.hides(n)))) return undefined;
		const replies = this.sql
			.exec<ReplyRow>('SELECT * FROM reply WHERE post = ? ORDER BY at, rowid', n)
			.toArray()
			.map((reply): ForumReply => ({
				id: reply.id,
				...(reply.under !== null && { under: reply.under }),
				settled: reply.id === row.settled,
				...toWords(reply, reader)
			}));
		// What a blocked person wrote goes, and its place stays only while others' replies are under it.
		const answered = new Set(replies.flatMap((r) => (r.writer && r.under ? [r.under] : [])));
		return {
			post: toPost(row),
			words: toWords(row, reader),
			replies: inReadingOrder(replies.filter((r) => r.writer || answered.has(r.id))),
			accepted: this.hasAccepted(reader.account)
		};
	}

	/** Accepts the rules as they are now; false when they changed since they were read. */
	async accept(account: string, rules: number): Promise<boolean> {
		if (rules !== FORUM_RULES_AT) return false;
		this.sql.exec('INSERT OR REPLACE INTO accepted (account, rules) VALUES (?, ?)', account, rules);
		return true;
	}

	/** Starts a post; its number. */
	async start(by: Writing, post: ForumPostRequest, now: number): Promise<number | ForumRefusal> {
		if (!this.hasAccepted(by.account)) return 'rules';
		if (this.writtenToday('post', by.account, now) >= POSTS_A_DAY) return 'limit';
		return this.sql
			.exec<{ n: number }>(
				`INSERT INTO post (account, username, icon, board, game, title, text, links, at, last_at,
					ask, status)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING n`,
				by.account,
				by.username,
				by.icon,
				post.board,
				post.game ?? null,
				post.title,
				post.text,
				by.links ? 1 : 0,
				now,
				now,
				post.ask ?? null,
				post.ask ? 'new' : null
			)
			.one().n;
	}

	/** Replies to a post, or under one of its replies; undefined once it is written. */
	async reply(
		by: Writing,
		n: number,
		text: string,
		under: string | undefined,
		blocked: string[],
		now: number
	): Promise<ForumRefusal | undefined> {
		const row = this.post(n);
		if (!row || blocked.includes(row.account ?? '')) return 'gone';
		if (row.review === 'hidden') return 'hidden';
		if (row.closed === 1) return 'closed';
		if (!this.hasAccepted(by.account)) return 'rules';
		const { count } = this.sql
			.exec<{ count: number }>('SELECT COUNT(*) AS count FROM reply WHERE post = ?', n)
			.one();
		if (count >= MAX_POST_REPLIES) return 'full';
		if (this.writtenToday('reply', by.account, now) >= REPLIES_A_DAY) return 'limit';
		const parent = under === undefined ? undefined : this.replyRow(n, under);
		if (under !== undefined && (!parent || blocked.includes(parent.account ?? ''))) return 'gone';
		this.sql.exec(
			`INSERT INTO reply (id, post, under, account, username, icon, text, links, at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			crypto.randomUUID(),
			n,
			// One level: a reply under a reply that is itself under one goes beside it.
			parent ? (parent.under ?? parent.id) : null,
			by.account,
			by.username,
			by.icon,
			text,
			by.links ? 1 : 0,
			now
		);
		this.sql.exec('UPDATE post SET last_at = ? WHERE n = ?', now, n);
		return undefined;
	}

	/**
	 * Changes the words of the account's own post; false when it isn't its own, or when it would
	 * move to or from App requests, which keeps more than a post.
	 */
	async editPost(by: Writing, n: number, post: ForumPostRequest, now: number): Promise<boolean> {
		return (
			this.sql.exec(
				`UPDATE post SET board = ?, game = ?, title = ?, text = ?, links = ?, edited_at = ?,
					ask = ?, review = ${REVIEW_OF_NEW_WORDS}
					WHERE n = ? AND account = ? AND (ask IS NULL) = ?`,
				post.board,
				post.game ?? null,
				post.title,
				post.text,
				by.links ? 1 : 0,
				now,
				post.ask ?? null,
				n,
				by.account,
				post.ask ? 0 : 1
			).rowsWritten > 0
		);
	}

	async editReply(by: Writing, n: number, id: string, text: string, now: number): Promise<boolean> {
		return (
			this.sql.exec(
				`UPDATE reply SET text = ?, links = ?, edited_at = ?, review = ${REVIEW_OF_NEW_WORDS}
					WHERE post = ? AND id = ? AND account = ?`,
				text,
				by.links ? 1 : 0,
				now,
				n,
				id,
				by.account
			).rowsWritten > 0
		);
	}

	/**
	 * Deletes a post's words, or a reply's: `by` its writer, or an admin when undefined. What others
	 * wrote under it stays, and with nothing under it nothing of it is left.
	 */
	async remove(n: number, reply: string | undefined, by?: string): Promise<boolean> {
		const row = this.rowOf({ n, reply });
		if (!row || row.account === null || (by !== undefined && row.account !== by)) return false;
		if (reply === undefined) this.clearPost(n);
		else this.clearReply(n, reply);
		this.tidy(n);
		return true;
	}

	/** Marks one of a post's replies as the answer, or none: only whoever wrote the post. */
	async settle(account: string, n: number, reply: string | undefined): Promise<boolean> {
		if (reply !== undefined && !this.replyRow(n, reply)?.account) return false;
		return (
			this.sql.exec(
				'UPDATE post SET settled = ? WHERE n = ? AND account = ?',
				reply ?? null,
				n,
				account
			).rowsWritten > 0
		);
	}

	/** Keeps a post first in the list, or no longer; for admins. */
	async pin(n: number, on: boolean): Promise<boolean> {
		return this.sql.exec('UPDATE post SET pinned = ? WHERE n = ?', on ? 1 : 0, n).rowsWritten > 0;
	}

	/** Closes a post to replies, or opens it again; for admins. */
	async close(n: number, on: boolean): Promise<boolean> {
		return this.sql.exec('UPDATE post SET closed = ? WHERE n = ?', on ? 1 : 0, n).rowsWritten > 0;
	}

	/** How far a request is; for admins. */
	async mark(n: number, status: RequestStatus): Promise<boolean> {
		return (
			this.sql.exec('UPDATE post SET status = ? WHERE n = ? AND ask IS NOT NULL', status, n)
				.rowsWritten > 0
		);
	}

	/** The requests among these posts, for an admin key: their words, but not who wrote them. */
	async requestWords(
		numbers: number[]
	): Promise<{ n: number; title: string; text: string; status: RequestStatus }[]> {
		return this.sql
			.exec<{ n: number; title: string; text: string; status: RequestStatus }>(
				`SELECT n, title, text, status FROM post WHERE ask IS NOT NULL AND account IS NOT NULL
					AND review IS NOT 'hidden' AND n IN (SELECT value FROM json_each(?))`,
				JSON.stringify(numbers)
			)
			.toArray();
	}

	/** Whose words a post or reply are, for the server alone: whom to block. */
	async accountOf(n: number, reply?: string): Promise<string | undefined> {
		return this.rowOf({ n, reply })?.account ?? undefined;
	}

	/** The words of a post or reply `reader` sees, for a report of it. */
	async wordsSeenBy(place: ForumPlace, reader: ForumReader): Promise<string | undefined> {
		const post = this.post(place.n);
		const row = this.rowOf(place);
		if (!post || !row || row.account === null) return undefined;
		if (!shows(post, reader) || !shows(row, reader)) return undefined;
		return place.reply === undefined ? `${post.title}\n\n${post.text}` : row.text;
	}

	/** The post a report is about, and who wrote the words it names. */
	async reported(place: ForumPlace): Promise<{ title: string; account?: string } | undefined> {
		const post = this.post(place.n);
		const account = this.rowOf(place)?.account;
		return post && { title: post.title, ...(account && { account }) };
	}

	/**
	 * Someone reported a post or reply. The one that makes it `REPORTS_TO_HIDE` people hides it;
	 * then the account whose words they are, to tell.
	 */
	async flag(place: ForumPlace, by: string): Promise<string | undefined> {
		const row = this.rowOf(place);
		if (!row?.account || row.account === by || row.review !== null) return undefined;
		const at = [place.n, place.reply ?? ''] as const;
		this.sql.exec(
			'INSERT OR IGNORE INTO flagged (post, reply, account) VALUES (?, ?, ?)',
			...at,
			by
		);
		const { count } = this.sql
			.exec<{ count: number }>(
				'SELECT COUNT(*) AS count FROM flagged WHERE post = ? AND reply = ?',
				...at
			)
			.one();
		if (count < REPORTS_TO_HIDE) return undefined;
		this.review(place, 'hidden');
		return row.account;
	}

	/**
	 * An admin found nothing wrong: it shows again, and more reports of the same words don't hide
	 * it. The account to tell when it was hidden; `onlyHidden` leaves anything else as it is.
	 */
	async keep(place: ForumPlace, onlyHidden = false): Promise<string | undefined> {
		const row = this.rowOf(place);
		if (!row?.account || (onlyHidden && row.review !== 'hidden')) return undefined;
		this.review(place, 'kept');
		return row.review === 'hidden' ? row.account : undefined;
	}

	/** How many posts and replies wait for an admin, hidden. */
	async waiting(): Promise<number> {
		return this.sql
			.exec<{ n: number }>(
				`SELECT (SELECT COUNT(*) FROM post WHERE review = 'hidden')
					+ (SELECT COUNT(*) FROM reply WHERE review = 'hidden') AS n`
			)
			.one().n;
	}

	/** Everything an account wrote. */
	async written(account: string): Promise<ForumWritten> {
		return {
			posts: this.sql
				.exec<ForumWritten['posts'][number] & Row>(
					'SELECT n, board, game, title, text, at FROM post WHERE account = ? ORDER BY at',
					account
				)
				.toArray(),
			replies: this.sql
				.exec<ForumWritten['replies'][number] & Row>(
					'SELECT post, text, at FROM reply WHERE account = ? ORDER BY at',
					account
				)
				.toArray()
		};
	}

	/** An admin closed the account: what `forget` clears goes, until `on` brings it back. */
	async show(account: string, on: boolean): Promise<void> {
		if (on) return this.bringBack(account);
		const own = 'SELECT n FROM post WHERE account = ?';
		const replies = 'SELECT id FROM reply WHERE account = ?';
		const around = 'SELECT post FROM reply WHERE account = ?';
		// With the deleted ones round them, which go when nothing is left under them.
		keepAside(
			this.sql,
			account,
			'post',
			`account = ? OR (account IS NULL AND n IN (${around}))`,
			account,
			account
		);
		keepAside(
			this.sql,
			account,
			'reply',
			`account = ? OR (account IS NULL AND post IN (${own} UNION ${around}))`,
			account,
			account,
			account
		);
		keepAside(
			this.sql,
			account,
			'flagged',
			`account = ? OR reply IN (${replies}) OR (reply = '' AND post IN (${own}))`,
			account,
			account,
			account
		);
		keepAside(this.sql, account, 'accepted', 'account = ?', account);
		this.takeOut(account);
	}

	private bringBack(account: string): void {
		const back = bringBack(this.sql, account);
		// Others may have replied since, or deleted a post it replied in.
		this.sql.exec('DELETE FROM reply WHERE post NOT IN (SELECT n FROM post)');
		this.sql.exec('DELETE FROM flagged WHERE post NOT IN (SELECT n FROM post)');
		for (const n of new Set(back.map(({ row }) => Number(row.n ?? row.post ?? 0)))) {
			this.sql.exec(
				`UPDATE post SET last_at = MAX(last_at,
					COALESCE((SELECT MAX(at) FROM reply WHERE reply.post = post.n), 0)) WHERE n = ?`,
				n
			);
			this.tidy(n);
		}
	}

	/** A deleted account: its words and name go; what others wrote under them stays. */
	async forget(account: string): Promise<void> {
		dropAside(this.sql, account);
		this.takeOut(account);
	}

	private takeOut(account: string): void {
		const posts = this.sql
			.exec<{ n: number }>('SELECT n FROM post WHERE account = ?', account)
			.toArray();
		const replies = this.sql
			.exec<{ id: string; post: number }>('SELECT id, post FROM reply WHERE account = ?', account)
			.toArray();
		for (const { n } of posts) this.clearPost(n);
		for (const { id, post } of replies) this.clearReply(post, id);
		for (const n of new Set([...posts.map((p) => p.n), ...replies.map((r) => r.post)])) {
			this.tidy(n);
		}
		this.sql.exec('DELETE FROM accepted WHERE account = ?', account);
		this.sql.exec('DELETE FROM flagged WHERE account = ?', account);
	}

	/** Every night: posts nobody wrote in since `before` go, with their replies. */
	async dropBefore(before: number): Promise<void> {
		this.sql.exec('DELETE FROM reply WHERE post IN (SELECT n FROM post WHERE last_at < ?)', before);
		this.sql.exec('DELETE FROM post WHERE last_at < ?', before);
		this.sql.exec('DELETE FROM flagged WHERE post NOT IN (SELECT n FROM post)');
	}

	private rowOf({ n, reply }: ForumPlace): PostRow | ReplyRow | undefined {
		return reply === undefined ? this.post(n) : this.replyRow(n, reply);
	}

	/** Whether a post, or a reply in it, is hidden. */
	private hides(n: number): boolean {
		return (
			this.sql
				.exec(
					`SELECT 1 FROM post WHERE n = ? AND review = 'hidden'
						UNION ALL SELECT 1 FROM reply WHERE post = ? AND review = 'hidden'`,
					n,
					n
				)
				.toArray().length > 0
		);
	}

	/** Settles how a post or reply stands; the reports counted so far are spent. */
	private review({ n, reply }: ForumPlace, state: 'hidden' | 'kept' | null): void {
		if (reply === undefined) this.sql.exec('UPDATE post SET review = ? WHERE n = ?', state, n);
		else this.sql.exec('UPDATE reply SET review = ? WHERE post = ? AND id = ?', state, n, reply);
		this.sql.exec('DELETE FROM flagged WHERE post = ? AND reply = ?', n, reply ?? '');
	}

	private post(n: number): PostRow | undefined {
		return this.sql
			.exec<PostRow>(`SELECT *, ${COUNT_REPLIES} AS replies FROM post WHERE n = ?`, n)
			.toArray()[0];
	}

	private replyRow(n: number, id: string): ReplyRow | undefined {
		return this.sql
			.exec<ReplyRow>('SELECT * FROM reply WHERE post = ? AND id = ?', n, id)
			.toArray()[0];
	}

	private hasAccepted(account: string): boolean {
		return (
			this.sql
				.exec('SELECT 1 FROM accepted WHERE account = ? AND rules = ?', account, FORUM_RULES_AT)
				.toArray().length > 0
		);
	}

	private writtenToday(table: 'post' | 'reply', account: string, now: number): number {
		return this.sql
			.exec<{ n: number }>(
				`SELECT COUNT(*) AS n FROM ${table} WHERE account = ? AND at > ?`,
				account,
				now - DAY_MS
			)
			.one().n;
	}

	private clearPost(n: number): void {
		this.sql.exec(
			`UPDATE post SET account = NULL, username = NULL, icon = NULL, game = NULL, title = '',
				ask = NULL, status = NULL, text = '', edited_at = NULL, settled = NULL WHERE n = ?`,
			n
		);
		this.review({ n }, null);
	}

	private clearReply(n: number, id: string): void {
		this.sql.exec(
			`UPDATE reply SET account = NULL, username = NULL, icon = NULL, text = '', edited_at = NULL
				WHERE post = ? AND id = ?`,
			n,
			id
		);
		this.review({ n, reply: id }, null);
		this.sql.exec('UPDATE post SET settled = NULL WHERE n = ? AND settled = ?', n, id);
	}

	/** Drops a post's deleted replies with none under them, and then the post if nothing is left. */
	private tidy(n: number): void {
		this.sql.exec(
			`DELETE FROM reply WHERE post = ? AND account IS NULL AND NOT EXISTS
				(SELECT 1 FROM reply AS below WHERE below.under = reply.id AND below.account IS NOT NULL)`,
			n
		);
		this.sql.exec(
			`DELETE FROM post WHERE n = ? AND account IS NULL AND NOT EXISTS
				(SELECT 1 FROM reply WHERE reply.post = post.n)`,
			n
		);
	}
}
