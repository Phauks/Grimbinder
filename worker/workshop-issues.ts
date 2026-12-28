/**
 * Issues in the Workshop object's own storage (src/lib/core/workshop/workshop-issues.ts), kept
 * by account id with the username they were written under.
 */
import {
	ISSUES_SHOWN,
	MAX_REPLIES,
	type WorkshopIssue,
	type WorkshopIssueRequest,
	type WorkshopIssues,
	type WorkshopIssueThread
} from '../src/lib/core/workshop/workshop-issues.ts';

/** Their tables, made with the object's others. */
export const ISSUE_TABLES = `
	CREATE TABLE IF NOT EXISTS issue (
		item TEXT NOT NULL,
		n INTEGER NOT NULL,
		account TEXT NOT NULL,
		author_name TEXT NOT NULL,
		title TEXT NOT NULL,
		text TEXT NOT NULL,
		version INTEGER NOT NULL,
		at INTEGER NOT NULL,
		open INTEGER NOT NULL DEFAULT 1,
		closed_version INTEGER,
		PRIMARY KEY (item, n)
	);
	CREATE INDEX IF NOT EXISTS issue_account ON issue (account);
	CREATE TABLE IF NOT EXISTS reply (
		id TEXT PRIMARY KEY,
		item TEXT NOT NULL,
		issue INTEGER NOT NULL,
		account TEXT NOT NULL,
		author_name TEXT NOT NULL,
		text TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	CREATE INDEX IF NOT EXISTS reply_issue ON reply (item, issue);
	CREATE INDEX IF NOT EXISTS reply_account ON reply (account);
`;

interface IssueRow extends Record<string, SqlStorageValue> {
	n: number;
	account: string;
	author_name: string;
	title: string;
	text: string;
	version: number;
	at: number;
	open: number;
	closed_version: number | null;
	replies: number;
}

const SELECT = `SELECT issue.*, (SELECT COUNT(*) FROM reply
	WHERE reply.item = issue.item AND reply.issue = issue.n) AS replies FROM issue`;

/** What anyone may see of an issue: never the account that opened it. */
function toIssue(row: IssueRow): WorkshopIssue {
	const fixedIn = row.open === 0 && row.closed_version !== null ? row.closed_version : 0;
	return {
		n: row.n,
		author: row.author_name,
		title: row.title,
		version: row.version,
		at: row.at,
		open: row.open === 1,
		...(fixedIn > row.version ? { fixedIn } : {}),
		replies: row.replies
	};
}

/** An item's issues for its page. */
export function issuesOf(sql: SqlStorage, item: string): WorkshopIssues {
	const some = (open: 0 | 1) =>
		sql
			.exec<IssueRow>(
				`${SELECT} WHERE item = ? AND open = ? ORDER BY at DESC LIMIT ?`,
				item,
				open,
				ISSUES_SHOWN
			)
			.toArray()
			.map(toIssue);
	return {
		open: sql
			.exec<{ n: number }>('SELECT COUNT(*) AS n FROM issue WHERE item = ? AND open = 1', item)
			.one().n,
		list: [...some(1), ...some(0)]
	};
}

function issueRow(sql: SqlStorage, item: string, n: number): IssueRow | undefined {
	return sql.exec<IssueRow>(`${SELECT} WHERE item = ? AND n = ?`, item, n).toArray()[0];
}

/** One issue opened, with its replies; `worksOn` marks the replies by who works on the item. */
export function issueThread(
	sql: SqlStorage,
	item: string,
	n: number,
	worksOn: (account: string) => boolean,
	account?: string
): WorkshopIssueThread | undefined {
	const row = issueRow(sql, item, n);
	if (!row) return undefined;
	const replies = sql
		.exec<{ id: string; account: string; author_name: string; text: string; at: number }>(
			`SELECT id, account, author_name, text, at FROM reply WHERE item = ? AND issue = ?
				ORDER BY at, rowid`,
			item,
			n
		)
		.toArray()
		.map((reply) => ({
			id: reply.id,
			author: reply.author_name,
			byAuthor: worksOn(reply.account),
			text: reply.text,
			at: reply.at,
			mine: reply.account === account
		}));
	return { issue: toIssue(row), text: row.text, replies, mine: row.account === account };
}

/** Opens an issue; its number. */
export function openIssue(
	sql: SqlStorage,
	item: string,
	account: string,
	authorName: string,
	issue: WorkshopIssueRequest,
	now: number
): number {
	const last = sql
		.exec<{ n: number | null }>(
			// A closed account's keep their numbers, for when it opens again (set-aside.ts).
			`SELECT MAX(n) AS n FROM (SELECT n FROM issue WHERE item = ?1 UNION ALL
				SELECT json_extract(held, '$.n') FROM set_aside
				WHERE place = 'issue' AND json_extract(held, '$.item') = ?1)`,
			item
		)
		.one().n;
	const n = (last ?? 0) + 1;
	sql.exec(
		`INSERT INTO issue (item, n, account, author_name, title, text, version, at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		item,
		n,
		account,
		authorName,
		issue.title,
		issue.text,
		issue.version,
		now
	);
	return n;
}

/** Adds a reply; false when the issue is gone or has as many as it takes. */
export function replyTo(
	sql: SqlStorage,
	item: string,
	n: number,
	account: string,
	authorName: string,
	text: string,
	now: number
): boolean {
	const row = issueRow(sql, item, n);
	if (!row || row.replies >= MAX_REPLIES) return false;
	sql.exec(
		'INSERT INTO reply (id, item, issue, account, author_name, text, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
		crypto.randomUUID(),
		item,
		n,
		account,
		authorName,
		text,
		now
	);
	return true;
}

/** Closes an issue at the item's version, or opens it again. */
export function setIssueOpen(
	sql: SqlStorage,
	item: string,
	n: number,
	open: boolean,
	version: number
): void {
	sql.exec(
		'UPDATE issue SET open = ?, closed_version = ? WHERE item = ? AND n = ?',
		open ? 1 : 0,
		open ? null : version,
		item,
		n
	);
}

/** Who opened an issue; undefined when it is gone. */
export function issueOpener(sql: SqlStorage, item: string, n: number): string | undefined {
	return issueRow(sql, item, n)?.account;
}

/** Deletes an issue with its replies, or one reply: its writer's own, or any for an admin. */
export function deleteFromIssue(
	sql: SqlStorage,
	item: string,
	n: number,
	reply: string | undefined,
	account: string,
	admin: boolean
): boolean {
	if (reply !== undefined) {
		return (
			sql.exec(
				'DELETE FROM reply WHERE id = ? AND item = ? AND issue = ? AND (account = ? OR ?)',
				reply,
				item,
				n,
				account,
				admin ? 1 : 0
			).rowsWritten > 0
		);
	}
	const opener = issueOpener(sql, item, n);
	if (opener === undefined || (opener !== account && !admin)) return false;
	sql.exec('DELETE FROM reply WHERE item = ? AND issue = ?', item, n);
	sql.exec('DELETE FROM issue WHERE item = ? AND n = ?', item, n);
	return true;
}

/** A deleted item: its issues go with it. */
export function dropIssues(sql: SqlStorage, item: string): void {
	sql.exec('DELETE FROM reply WHERE item = ?', item);
	sql.exec('DELETE FROM issue WHERE item = ?', item);
}

/** A deleted account: the issues it opened, with their replies, and its own replies go. */
export function forgetIssues(sql: SqlStorage, account: string): void {
	sql.exec(
		`DELETE FROM reply WHERE account = ? OR EXISTS (SELECT 1 FROM issue
			WHERE issue.item = reply.item AND issue.n = reply.issue AND issue.account = ?)`,
		account,
		account
	);
	sql.exec('DELETE FROM issue WHERE account = ?', account);
}

/** An issue or reply an account wrote, for its own copy of its data. */
export interface WrittenIssue {
	item: string;
	/** The issue's number on its item. */
	issue: number;
	/** The issue's title; none on a reply. */
	title?: string;
	text: string;
	at: number;
}

export function issuesBy(sql: SqlStorage, account: string): WrittenIssue[] {
	return [
		...sql.exec<WrittenIssue & Record<string, SqlStorageValue>>(
			'SELECT item, n AS issue, title, text, at FROM issue WHERE account = ? ORDER BY at',
			account
		),
		...sql.exec<WrittenIssue & Record<string, SqlStorageValue>>(
			'SELECT item, issue, text, at FROM reply WHERE account = ? ORDER BY at',
			account
		)
	];
}
