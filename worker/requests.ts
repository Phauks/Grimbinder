/**
 * What the forum's App requests board keeps outside the forum (Trevor, 2026-12-25: "Yes, one
 * board for every request"): the requests only their writer and the admins read, and what a public
 * one was sent with. Both are reports of a kind everyone may send (`isRequest`), in the ReportBox
 * (report-box.ts), whose thin methods call these.
 *
 * A public request's row holds the forum post's number in `post` and none of its words, which are
 * the forum's alone; so a nightly copy of the reports holds nothing anyone wrote in the forum.
 */
import {
	MAX_POST_REPLIES,
	type ForumWriter,
	type RequestAsk,
	type RequestStatus
} from '../src/lib/core/forum/forum.ts';
import {
	APPLY_KIND,
	askOf,
	KIND_OF,
	PRIVATE_REPORT_KINDS,
	type ReportKind
} from '../src/lib/core/protocol/reports/reports-protocol.ts';

const TABLES = `
	CREATE TABLE IF NOT EXISTS request_reply (
		id TEXT PRIMARY KEY,
		report INTEGER NOT NULL,
		account TEXT NOT NULL,
		username TEXT NOT NULL,
		icon TEXT,
		text TEXT NOT NULL,
		at INTEGER NOT NULL,
		edited_at INTEGER
	);
	CREATE INDEX IF NOT EXISTS request_reply_report ON request_reply (report, at);
`;

export function requestTables(sql: SqlStorage): void {
	sql.exec(TABLES);
	const columns = sql.exec<{ name: string }>('PRAGMA table_info(reports)').toArray();
	// The forum post it was sent with, and its latest reply when it is private.
	for (const name of ['post', 'last_at']) {
		if (columns.some((column) => column.name === name)) continue;
		sql.exec(`ALTER TABLE reports ADD COLUMN ${name} INTEGER`);
	}
	sql.exec('CREATE INDEX IF NOT EXISTS reports_post ON reports (post) WHERE post IS NOT NULL');
}

const HARM = PRIVATE_REPORT_KINDS.map((kind) => `'${kind}'`).join(', ');
/** A report someone can keep private, in SQL: not in the forum, and about nothing harmful. */
const IS_PRIVATE = `post IS NULL AND kind NOT IN (${HARM})`;

type Row = Record<string, SqlStorageValue>;

/** A request kept private, as the routes show it once its writer's name is looked up. */
export interface PrivateRequest {
	id: number;
	kind: ReportKind;
	title: string;
	text: string;
	status: RequestStatus;
	at: number;
	lastAt: number;
	replies: number;
	account?: string;
}

export interface RequestReply extends ForumWriter {
	id: string;
	account: string;
	text: string;
	at: number;
	editedAt?: number;
}

/** Which private requests someone sees. */
export interface RequestsAsked {
	/** Whose; every one for the admins, when undefined. */
	account?: string;
	search?: string;
	status?: RequestStatus;
	/** The first this many, by latest activity. */
	limit: number;
}

interface RequestRow extends Row {
	id: number;
	kind: string;
	title: string;
	body: string;
	status: string;
	created_at: number;
	last_at: number;
	replies: number;
	user_id: string | null;
}

const COLUMNS = `id, kind, title, body, status, created_at, user_id,
	COALESCE(last_at, created_at) AS last_at,
	(SELECT COUNT(*) FROM request_reply WHERE request_reply.report = reports.id) AS replies`;

const toRequest = (row: RequestRow): PrivateRequest => ({
	id: row.id,
	kind: row.kind as ReportKind,
	title: row.title,
	text: row.body,
	status: row.status as RequestStatus,
	at: row.created_at,
	lastAt: row.last_at,
	replies: row.replies,
	...(row.user_id !== null && { account: row.user_id })
});

/** `%` and `_` in what someone looks for mean themselves. */
export const like = (words: string) => `%${words.replace(/[\\%_]/g, '\\$&')}%`;

export function listRequests(
	sql: SqlStorage,
	{ account, search, status, limit }: RequestsAsked
): { requests: PrivateRequest[]; count: number } {
	const words = search?.split(/\s+/).map(like) ?? [];
	const where = [
		IS_PRIVATE,
		...(account === undefined ? [] : ['user_id = ?']),
		...(status ? ['status = ?'] : []),
		...words.map(() => `(title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')`)
	].join(' AND ');
	const values = [
		...(account === undefined ? [] : [account]),
		...(status ? [status] : []),
		...words.flatMap((word) => [word, word])
	];
	return {
		requests: sql
			.exec<RequestRow>(
				`SELECT ${COLUMNS} FROM reports WHERE ${where}
				 ORDER BY COALESCE(last_at, created_at) DESC, id DESC LIMIT ?`,
				...values,
				limit
			)
			.toArray()
			.map(toRequest),
		count: sql
			.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM reports WHERE ${where}`, ...values)
			.one().n
	};
}

const find = (sql: SqlStorage, id: number) =>
	sql
		.exec<RequestRow>(`SELECT ${COLUMNS} FROM reports WHERE id = ? AND ${IS_PRIVATE}`, id)
		.toArray()[0];

export function readRequest(
	sql: SqlStorage,
	id: number
): { request: PrivateRequest; replies: RequestReply[] } | undefined {
	const row = find(sql, id);
	return row && { request: toRequest(row), replies: repliesTo(sql, 'report = ?', id) };
}

function repliesTo(sql: SqlStorage, where: string, value: SqlStorageValue): RequestReply[] {
	return sql
		.exec<
			Row & {
				id: string;
				account: string;
				username: string;
				icon: string | null;
				text: string;
				at: number;
				edited_at: number | null;
			}
		>(`SELECT * FROM request_reply WHERE ${where} ORDER BY at, rowid`, value)
		.toArray()
		.map(({ id, account, username, icon, text, at, edited_at }) => ({
			id,
			account,
			username,
			icon,
			text,
			at,
			...(edited_at !== null && { editedAt: edited_at })
		}));
}

/** What an account wrote under private requests, for its own copy of its data. */
export const repliesBy = (sql: SqlStorage, account: string) =>
	repliesTo(sql, 'account = ?', account).map(({ text, at }) => ({ text, at }));

/** False when the request is gone, or takes no more. */
export function addReply(
	sql: SqlStorage,
	id: number,
	by: ForumWriter & { account: string },
	text: string,
	now: number
): boolean {
	const row = find(sql, id);
	if (!row || row.replies >= MAX_POST_REPLIES) return false;
	sql.exec(
		`INSERT INTO request_reply (id, report, account, username, icon, text, at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		crypto.randomUUID(),
		id,
		by.account,
		by.username,
		by.icon,
		text,
		now
	);
	sql.exec('UPDATE reports SET last_at = ? WHERE id = ?', now, id);
	return true;
}

/** Changes the account's own request, or its own reply under one. */
export function editRequest(
	sql: SqlStorage,
	id: number,
	account: string,
	words: { title: string; text: string; ask: RequestAsk } | { reply: string; text: string },
	now: number
): boolean {
	if ('reply' in words) {
		return (
			sql.exec(
				'UPDATE request_reply SET text = ?, edited_at = ? WHERE report = ? AND id = ? AND account = ?',
				words.text,
				now,
				id,
				words.reply,
				account
			).rowsWritten > 0
		);
	}
	const row = find(sql, id);
	if (!row || row.user_id !== account) return false;
	const kind = row.kind as ReportKind;
	sql.exec(
		'UPDATE reports SET title = ?, body = ?, kind = ? WHERE id = ?',
		words.title,
		words.text,
		// An application stays one, whatever the form asked.
		kind === APPLY_KIND || askOf(kind) === words.ask ? kind : KIND_OF[words.ask],
		id
	);
	return true;
}

/** Deletes a private request with its replies, or one reply: `by` its writer, or an admin. */
export function removeRequest(
	sql: SqlStorage,
	id: number,
	reply: string | undefined,
	by?: string
): boolean {
	if (reply !== undefined) {
		return (
			sql.exec(
				'DELETE FROM request_reply WHERE report = ? AND id = ? AND (?3 IS NULL OR account = ?3)',
				id,
				reply,
				by ?? null
			).rowsWritten > 0
		);
	}
	const row = find(sql, id);
	if (!row || (by !== undefined && row.user_id !== by)) return false;
	sql.exec('DELETE FROM reports WHERE id = ?', id);
	dropReplies(sql);
	return true;
}

/** Replies go with the request they are under. */
export function dropReplies(sql: SqlStorage): void {
	sql.exec('DELETE FROM request_reply WHERE report NOT IN (SELECT id FROM reports)');
}

/** Every night: requests nobody closed since `before`, and what public ones were sent with. */
export function dropUnclosed(sql: SqlStorage, before: number): void {
	sql.exec(
		`DELETE FROM reports WHERE kind NOT IN (${HARM}) AND status NOT IN ('done', 'declined')
		 AND created_at < ?`,
		before
	);
	dropReplies(sql);
}
