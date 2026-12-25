/**
 * What the picture check said of each picture, by the hash of its bytes, kept in the ReportBox
 * beside the report that asks an admin about one. The picture itself is kept only while it waits.
 */
import type { PictureState } from '../../src/lib/core/protocol/pictures/picture-check.ts';

export const PICTURE_TABLE = `
	CREATE TABLE IF NOT EXISTS picture (
		hash TEXT PRIMARY KEY,
		state TEXT NOT NULL,
		at INTEGER NOT NULL,
		report INTEGER,
		type TEXT,
		bytes BLOB
	);
`;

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

/** An admin's decision: the picture itself goes, and what was decided stays. */
export function decidePicture(
	sql: SqlStorage,
	report: number,
	allow: boolean,
	now: number
): boolean {
	const { rowsWritten } = sql.exec(
		`UPDATE picture SET state = ?, at = ?, type = NULL, bytes = NULL
		 WHERE report = ? AND state = 'asked'`,
		allow ? 'fine' : 'removed',
		now,
		report
	);
	return rowsWritten > 0;
}

/** Forgets pictures that wait with no report left to answer them. */
export function dropUnasked(sql: SqlStorage): void {
	sql.exec("DELETE FROM picture WHERE state = 'asked' AND report NOT IN (SELECT id FROM reports)");
}

/** Forgets what the checker said before `before`; what an admin decided stays. */
export function dropChecked(sql: SqlStorage, before: number): void {
	sql.exec('DELETE FROM picture WHERE report IS NULL AND at < ?', before);
}
