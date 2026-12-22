import { DurableObject } from 'cloudflare:workers';
import type { ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import {
	CHAT_BURST,
	CHAT_WINDOW_MS,
	REACTIONS,
	type Reaction
} from '../../src/lib/core/sync/room-chat.ts';
import {
	ACCOUNT_SCOPE,
	LINES_PER_PAGE,
	MESSAGE_TTL_MS,
	type ChatKind
} from '../../src/lib/features/messages/messages-protocol.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ChatMember {
	id: string;
	/** `asked`: a friend asked them in and they haven't answered. */
	state: 'in' | 'asked';
	/** Who asked them. */
	by: string | null;
	/** They see lines from here on: when they were asked. */
	since: number;
}

export interface ChatInfo {
	kind: ChatKind;
	name: string;
	/** A group's owner turned its chat off. */
	off: boolean;
	/** Empty for a group: its members are the group's own (worker/friends/group.ts). */
	members: ChatMember[];
}

type Row = { id: number; sender: string; text: string; at: number; reply_to: number | null };

/**
 * One chat between accounts (messages-protocol.ts), named by its id: who is in it, what they
 * wrote, and how far each has read. Who may call what is checked first, in messages.ts. A line
 * lives only here, so deleting it deletes it for everyone, and each goes a year after it was sent.
 */
export class AccountChatRoom extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS info (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				kind TEXT NOT NULL,
				name TEXT NOT NULL,
				off INTEGER NOT NULL DEFAULT 0
			);
			CREATE TABLE IF NOT EXISTS member (
				id TEXT PRIMARY KEY,
				state TEXT NOT NULL,
				asked_by TEXT,
				since INTEGER NOT NULL
			);
			-- When each account last read the chat. Never shown to anyone else. A group's chat will
			-- have channels (Trevor, 2026-12-22), so a line and what was read name theirs; 0 is the first.
			CREATE TABLE IF NOT EXISTS seen (
				id TEXT NOT NULL,
				channel INTEGER NOT NULL DEFAULT 0,
				at INTEGER NOT NULL,
				PRIMARY KEY (id, channel)
			);
			CREATE TABLE IF NOT EXISTS line (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				sender TEXT NOT NULL,
				text TEXT NOT NULL,
				at INTEGER NOT NULL,
				reply_to INTEGER,
				channel INTEGER NOT NULL DEFAULT 0
			);
			CREATE INDEX IF NOT EXISTS line_at ON line (at);
			-- What an edited line said before, and when it was replaced.
			CREATE TABLE IF NOT EXISTS version (
				line INTEGER NOT NULL,
				text TEXT NOT NULL,
				at INTEGER NOT NULL
			);
			CREATE INDEX IF NOT EXISTS version_line ON version (line);
			CREATE TABLE IF NOT EXISTS reaction (
				line INTEGER NOT NULL,
				who TEXT NOT NULL,
				emoji TEXT NOT NULL,
				PRIMARY KEY (line, emoji, who)
			);
		`);
	}

	/** Opens the chat; one that is open already stays as it is. */
	async start(kind: ChatKind, name: string, members: ChatMember[]): Promise<void> {
		if (this.sql.exec('SELECT 1 FROM info').toArray().length) return;
		this.sql.exec('INSERT INTO info (id, kind, name) VALUES (1, ?, ?)', kind, name);
		await this.ask(members);
	}

	/** Puts people in, or asks them; someone in it or asked already stays as they are. */
	async ask(members: ChatMember[]): Promise<void> {
		for (const { id, state, by, since } of members) {
			this.sql.exec(
				'INSERT OR IGNORE INTO member (id, state, asked_by, since) VALUES (?, ?, ?, ?)',
				id,
				state,
				by,
				since
			);
		}
	}

	/** Someone asked joins. False when they weren't asked. */
	async join(id: string): Promise<boolean> {
		return (
			this.sql.exec("UPDATE member SET state = 'in' WHERE id = ? AND state = 'asked'", id)
				.rowsWritten > 0
		);
	}

	/** Someone leaves, or says no. What they wrote stays. */
	async leave(id: string): Promise<void> {
		this.sql.exec('DELETE FROM member WHERE id = ?', id);
	}

	async info(): Promise<ChatInfo | undefined> {
		const row = this.sql
			.exec<{ kind: ChatKind; name: string; off: number }>('SELECT kind, name, off FROM info')
			.toArray()[0];
		if (!row) return undefined;
		const members = this.sql
			.exec<{ id: string; state: 'in' | 'asked'; asked_by: string | null; since: number }>(
				'SELECT id, state, asked_by, since FROM member ORDER BY since, rowid'
			)
			.toArray()
			.map(({ id, state, asked_by: by, since }) => ({ id, state, by, since }));
		return { kind: row.kind, name: row.name, off: row.off === 1, members };
	}

	async switchOff(off: boolean): Promise<void> {
		this.sql.exec('UPDATE info SET off = ?', off ? 1 : 0);
	}

	private withDetails(rows: Row[]): ChatLine[] {
		if (!rows.length) return [];
		const ids = rows.map((row) => row.id);
		const [low, high] = [Math.min(...ids), Math.max(...ids)];
		const lines = new Map(
			rows.map(({ id, sender, text, at, reply_to: replyTo }): [number, ChatLine] => [
				id,
				{
					id: String(id),
					from: sender,
					text,
					at,
					scope: ACCOUNT_SCOPE,
					...(replyTo === null ? {} : { replyTo: String(replyTo) })
				}
			])
		);
		for (const { line, text, at } of this.sql.exec<{ line: number; text: string; at: number }>(
			'SELECT line, text, at FROM version WHERE line BETWEEN ? AND ? ORDER BY rowid',
			low,
			high
		)) {
			const of = lines.get(line);
			if (of) of.history = [...(of.history ?? []), { text, at }];
		}
		for (const { line, who, emoji } of this.sql.exec<{
			line: number;
			who: string;
			emoji: string;
		}>(
			'SELECT line, who, emoji FROM reaction WHERE line BETWEEN ? AND ? ORDER BY rowid',
			low,
			high
		)) {
			const of = lines.get(line);
			if (!of || !REACTIONS.includes(emoji as Reaction)) continue;
			const key = emoji as Reaction;
			of.reactions = { ...of.reactions, [key]: [...(of.reactions?.[key] ?? []), who] };
		}
		return [...lines.values()];
	}

	/** One line as it is now. */
	private line(id: number): ChatLine | undefined {
		return this.withDetails(
			this.sql
				.exec<Row>('SELECT id, sender, text, at, reply_to FROM line WHERE id = ?', id)
				.toArray()
		)[0];
	}

	/** The newest page of lines sent from `since` on, oldest first; `before` a line, the page before it. */
	async lines(since: number, before?: number): Promise<{ lines: ChatLine[]; more: boolean }> {
		const rows = this.sql
			.exec<Row>(
				`SELECT id, sender, text, at, reply_to FROM line
				WHERE at >= ? AND id < ? ORDER BY id DESC LIMIT ?`,
				since,
				before ?? Number.MAX_SAFE_INTEGER,
				LINES_PER_PAGE + 1
			)
			.toArray();
		const more = rows.length > LINES_PER_PAGE;
		return { lines: this.withDetails(rows.slice(0, LINES_PER_PAGE).reverse()), more };
	}

	/**
	 * The newest line for `me`'s list and how many they haven't read, leaving out `hidden`'s. In
	 * a chat they never opened, lines count as unread from `unreadFrom` on.
	 */
	async summary(
		me: string,
		hidden: string[],
		since: number,
		unreadFrom: number
	): Promise<{ last?: ChatLine; unread: number }> {
		this.sql.exec('INSERT OR IGNORE INTO seen (id, at) VALUES (?, ?)', me, unreadFrom);
		const { at: read } = this.sql
			.exec<{ at: number }>('SELECT at FROM seen WHERE id = ?', me)
			.one();
		// The ids as one JSON value: a statement takes only so many bound values.
		const out = JSON.stringify(hidden);
		const last = this.sql
			.exec<Row>(
				`SELECT id, sender, text, at, reply_to FROM line
				WHERE at >= ? AND sender NOT IN (SELECT value FROM json_each(?))
				ORDER BY id DESC LIMIT 1`,
				since,
				out
			)
			.toArray();
		const { n: unread } = this.sql
			.exec<{ n: number }>(
				`SELECT COUNT(*) AS n FROM line WHERE at >= ? AND at > ? AND sender != ?
				AND sender NOT IN (SELECT value FROM json_each(?))`,
				since,
				read,
				me,
				out
			)
			.one();
		return { ...(last.length ? { last: this.withDetails(last)[0] } : {}), unread };
	}

	/** Read up to `at`; never back. */
	async read(me: string, at: number): Promise<void> {
		this.sql.exec(
			`INSERT INTO seen (id, at) VALUES (?, ?)
			ON CONFLICT (id, channel) DO UPDATE SET at = MAX(at, excluded.at)`,
			me,
			at
		);
	}

	/** Accounts that read the chat since then: who a big group's new lines are sent to at once. */
	async readers(since: number): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM seen WHERE at >= ?', since)
			.toArray()
			.map((row) => row.id);
	}

	/** Adds a line; undefined when its sender has just sent too many. */
	async send(
		me: string,
		text: string,
		replyTo: number | undefined,
		now: number
	): Promise<ChatLine | undefined> {
		const { n } = this.sql
			.exec<{ n: number }>(
				'SELECT COUNT(*) AS n FROM line WHERE at > ? AND sender = ?',
				now - CHAT_WINDOW_MS,
				me
			)
			.one();
		if (n >= CHAT_BURST) return undefined;
		const { id } = this.sql
			.exec<{ id: number }>(
				'INSERT INTO line (sender, text, at, reply_to) VALUES (?, ?, ?, ?) RETURNING id',
				me,
				text,
				now,
				replyTo ?? null
			)
			.one();
		await this.read(me, now);
		if ((await this.ctx.storage.getAlarm()) === null) {
			await this.ctx.storage.setAlarm(now + MESSAGE_TTL_MS);
		}
		return this.line(id);
	}

	/** Changes `me`'s own line, keeping what it said; undefined when it isn't theirs. */
	async edit(me: string, id: number, text: string, now: number): Promise<ChatLine | undefined> {
		const line = this.line(id);
		if (line?.from !== me) return undefined;
		if (line.text === text) return line;
		this.sql.exec('INSERT INTO version (line, text, at) VALUES (?, ?, ?)', id, line.text, now);
		this.sql.exec('UPDATE line SET text = ? WHERE id = ?', text, id);
		return this.line(id);
	}

	/** Who wrote a line sent from `since` on, and what it says. */
	async wrote(id: number, since: number): Promise<{ from: string; text: string } | undefined> {
		const line = this.line(id);
		return line && line.at >= since ? { from: line.from, text: line.text } : undefined;
	}

	/** Deletes a line, `me`'s own unless they may delete `any`. False when there was none. */
	async deleteLine(me: string, id: number, any: boolean): Promise<boolean> {
		const line = this.line(id);
		if (!line || (line.from !== me && !any)) return false;
		this.dropLines('id = ?', id);
		return true;
	}

	/**
	 * Adds or takes back a reaction; undefined when there is no such line, or it was sent before
	 * `since`, when `me` wasn't there to read it.
	 */
	async react(
		me: string,
		id: number,
		emoji: Reaction,
		on: boolean,
		since: number
	): Promise<ChatLine | undefined> {
		if ((this.line(id)?.at ?? -1) < since) return undefined;
		if (on) {
			this.sql.exec(
				'INSERT OR IGNORE INTO reaction (line, who, emoji) VALUES (?, ?, ?)',
				id,
				me,
				emoji
			);
		} else {
			this.sql.exec('DELETE FROM reaction WHERE line = ? AND who = ? AND emoji = ?', id, me, emoji);
		}
		return this.line(id);
	}

	/** Deletes the lines `where` holds for, with everything kept about them. */
	private dropLines(where: string, value: SqlStorageValue): void {
		for (const table of ['version', 'reaction']) {
			this.sql.exec(
				`DELETE FROM ${table} WHERE line IN (SELECT id FROM line WHERE ${where})`,
				value
			);
		}
		this.sql.exec(`DELETE FROM line WHERE ${where}`, value);
	}

	/** What `me` wrote and reacted, for "Download my data". */
	async sentBy(
		me: string
	): Promise<{ lines: ChatLine[]; reactions: { to: number; emoji: string }[] }> {
		const rows = this.sql
			.exec<Row>('SELECT id, sender, text, at, reply_to FROM line WHERE sender = ? ORDER BY id', me)
			.toArray();
		const lines = this.withDetails(rows).map(({ reactions, ...line }) => {
			void reactions;
			return line;
		});
		const reactions = this.sql
			.exec<{ to: number; emoji: string }>(
				`SELECT line.at AS "to", emoji FROM reaction JOIN line ON line.id = reaction.line WHERE who = ?`,
				me
			)
			.toArray()
			.map(({ to, emoji }) => ({ to, emoji }));
		return { lines, reactions };
	}

	/** `id`'s account was deleted: everything they wrote goes. Returns who is left. */
	async forget(id: string): Promise<ChatMember[]> {
		this.dropLines('sender = ?', id);
		this.sql.exec('DELETE FROM reaction WHERE who = ?', id);
		this.sql.exec('DELETE FROM seen WHERE id = ?', id);
		this.sql.exec('DELETE FROM member WHERE id = ?', id);
		this.sql.exec('UPDATE member SET asked_by = NULL WHERE asked_by = ?', id);
		return (await this.info())?.members ?? [];
	}

	/** The chat goes, with everything in it. */
	async erase(): Promise<void> {
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		this.createTables();
	}

	/** Lines go a year after they were sent (MESSAGE_TTL_MS), swept at most once a day. */
	override async alarm(): Promise<void> {
		const now = Date.now();
		this.dropLines('at <= ?', now - MESSAGE_TTL_MS);
		const oldest = this.sql.exec<{ at: number | null }>('SELECT MIN(at) AS at FROM line').one().at;
		if (oldest !== null) {
			await this.ctx.storage.setAlarm(Math.max(oldest + MESSAGE_TTL_MS, now + DAY_MS));
		}
	}
}
