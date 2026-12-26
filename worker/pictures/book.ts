/**
 * What the picture check said of each picture, by the hash of its bytes, kept in the ReportBox
 * beside the report that asks an admin about one. The picture itself is kept only while it waits.
 */
import type {
	PictureState,
	PictureVerdict
} from '../../src/lib/core/protocol/pictures/picture-check.ts';
import type { ReportRule } from '../../src/lib/core/protocol/reports/report-rules.ts';

const PICTURE_TABLE = `
	CREATE TABLE IF NOT EXISTS picture (
		hash TEXT PRIMARY KEY,
		state TEXT NOT NULL,
		at INTEGER NOT NULL,
		report INTEGER,
		type TEXT,
		bytes BLOB,
		rule TEXT
	);
	-- Pictures reported as child abuse. No route reads this: only whoever holds the Cloudflare
	-- account can, to answer the authorities.
	CREATE TABLE IF NOT EXISTS locked_picture (
		hash TEXT PRIMARY KEY,
		type TEXT NOT NULL,
		bytes BLOB NOT NULL,
		report INTEGER NOT NULL,
		account TEXT,
		username TEXT,
		email TEXT,
		at INTEGER NOT NULL
	);
	-- Which owners were told what became of a picture of theirs, so each hears it once.
	CREATE TABLE IF NOT EXISTS picture_told (
		hash TEXT NOT NULL,
		account TEXT NOT NULL,
		state TEXT NOT NULL,
		at INTEGER NOT NULL,
		PRIMARY KEY (hash, account, state)
	);
`;

export function openPictureTables(sql: SqlStorage): void {
	sql.exec(PICTURE_TABLE);
	// The rule a removed picture broke (2026-12-26); one removed before then has none.
	const columns = sql.exec<{ name: string }>('PRAGMA table_info(picture)').toArray();
	if (!columns.some(({ name }) => name === 'rule')) {
		sql.exec('ALTER TABLE picture ADD COLUMN rule TEXT');
	}
}

/** Whose picture it was, kept with a locked one as the account may be gone by the time it matters. */
export interface PictureSender {
	account: string;
	username?: string | null;
	email?: string;
}

/** A picture an admin is asked about. */
export interface AskedPicture {
	hash: string;
	type: string;
	bytes: ArrayBuffer;
}

export function pictureState(sql: SqlStorage, hash: string): PictureState | undefined {
	return sql
		.exec<{ state: PictureState }>('SELECT state FROM picture WHERE hash = ?', hash)
		.toArray()[0]?.state;
}

/** The rule an admin said a removed picture broke; undefined for one removed before they said. */
export function brokenRule(sql: SqlStorage, hash: string): ReportRule | undefined {
	return (
		sql
			.exec<{
				rule: ReportRule | null;
			}>("SELECT rule FROM picture WHERE hash = ? AND state = 'removed'", hash)
			.toArray()[0]?.rule ?? undefined
	);
}

/** Keeps what the checker said, unless something is known already; what holds now. */
export function noteChecked(
	sql: SqlStorage,
	hash: string,
	state: 'fine' | 'held',
	now: number
): PictureState {
	sql.exec('INSERT OR IGNORE INTO picture (hash, state, at) VALUES (?, ?, ?)', hash, state, now);
	return pictureState(sql, hash) ?? state;
}

/** The picture waits for an admin, who finds it in `report`. */
export function noteAsked(
	sql: SqlStorage,
	{ hash, type, bytes }: AskedPicture,
	report: number,
	now: number
): void {
	sql.exec(
		`INSERT OR REPLACE INTO picture (hash, state, at, report, type, bytes)
		 VALUES (?, 'asked', ?, ?, ?, ?)`,
		hash,
		now,
		report,
		type,
		bytes
	);
}

/** The report that asks about a picture, while no admin has decided. */
export function askingReport(sql: SqlStorage, hash: string): number | undefined {
	return sql
		.exec<{ report: number }>("SELECT report FROM picture WHERE hash = ? AND state = 'asked'", hash)
		.toArray()[0]?.report;
}

/** Whether it was reported as child abuse. */
export function isLocked(sql: SqlStorage, hash: string): boolean {
	return sql.exec('SELECT 1 FROM locked_picture WHERE hash = ?', hash).toArray().length > 0;
}

/**
 * When pictures of an account's were reported as child abuse, of those its owner was told are
 * removed. The admin log names no account for one, which its owner could otherwise tell it by.
 */
export function lockedAndTold(sql: SqlStorage, account: string): number[] {
	return sql
		.exec<{ at: number }>(
			`SELECT locked_picture.at FROM locked_picture JOIN picture_told USING (hash, account)
			 WHERE account = ? AND state = 'removed'`,
			account
		)
		.toArray()
		.map(({ at }) => at);
}

/** The picture a report asks about, while no admin has decided. */
export function askedPicture(
	sql: SqlStorage,
	report: number
): { type: string; bytes: ArrayBuffer } | undefined {
	return sql
		.exec<{ type: string; bytes: ArrayBuffer }>(
			"SELECT type, bytes FROM picture WHERE report = ? AND state = 'asked'",
			report
		)
		.toArray()[0];
}

/**
 * An admin's decision: the picture itself goes, but for a locked copy of child abuse, and what
 * was decided stays, with the `rule` a removed one broke. The picture's hash, or undefined when
 * none waits in `report`.
 */
export function decidePicture(
	sql: SqlStorage,
	report: number,
	decision: PictureVerdict,
	now: number,
	{ sender, rule }: { sender?: PictureSender; rule?: ReportRule } = {}
): string | undefined {
	if (decision === 'child-abuse') {
		sql.exec(
			`INSERT OR IGNORE INTO locked_picture (hash, type, bytes, report, account, username, email, at)
			 SELECT hash, type, bytes, report, ?, ?, ?, ? FROM picture WHERE report = ? AND state = 'asked'`,
			sender?.account ?? null,
			sender?.username ?? null,
			sender?.email ?? null,
			now,
			report
		);
	}
	return sql
		.exec<{ hash: string }>(
			`UPDATE picture SET state = ?, at = ?, rule = ?, type = NULL, bytes = NULL
			 WHERE report = ? AND state = 'asked' RETURNING hash`,
			decision === 'allow' ? 'fine' : 'removed',
			now,
			rule ?? null,
			report
		)
		.toArray()[0]?.hash;
}

/** Whether `account` has yet to hear that its picture is `state`; from now on it has. */
export function firstTold(
	sql: SqlStorage,
	hash: string,
	account: string,
	state: PictureState,
	now: number
): boolean {
	return (
		sql.exec(
			'INSERT OR IGNORE INTO picture_told (hash, account, state, at) VALUES (?, ?, ?, ?)',
			hash,
			account,
			state,
			now
		).rowsWritten > 0
	);
}

/** The account didn't hear it after all, so it is told the next time. */
export function untell(sql: SqlStorage, hash: string, account: string, state: PictureState): void {
	sql.exec(
		'DELETE FROM picture_told WHERE hash = ? AND account = ? AND state = ?',
		hash,
		account,
		state
	);
}

/** Forgets what a deleted account was told; what the law says to keep (`locked_picture`) stays. */
export function forgetTold(sql: SqlStorage, account: string): void {
	sql.exec('DELETE FROM picture_told WHERE account = ?', account);
}

/** Forgets what was locked before `before`, when the law no longer asks for it. */
export function dropLocked(sql: SqlStorage, before: number): void {
	sql.exec('DELETE FROM locked_picture WHERE at < ?', before);
}

/** Forgets pictures that wait with no report left to answer them. */
export function dropUnasked(sql: SqlStorage): void {
	sql.exec("DELETE FROM picture WHERE state = 'asked' AND report NOT IN (SELECT id FROM reports)");
}

/** Forgets what the checker said before `before`; what an admin decided stays. */
export function dropChecked(sql: SqlStorage, before: number): void {
	sql.exec('DELETE FROM picture WHERE report IS NULL AND at < ?', before);
	sql.exec('DELETE FROM picture_told WHERE at < ?', before);
}
