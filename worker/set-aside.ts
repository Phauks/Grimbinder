/**
 * What an account wrote among other people's things (a chat, the forum, the Workshop) while an
 * admin has closed it (core/protocol/account/closing.ts). Its rows leave their tables, so nothing
 * that reads those can show them, and wait here as they were until it opens again or is erased.
 */
import type { Row } from './copies/rows.ts';

export const ASIDE_TABLE = `
	CREATE TABLE IF NOT EXISTS set_aside (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		account TEXT NOT NULL,
		place TEXT NOT NULL,
		held TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS set_aside_account ON set_aside (account);
`;

/**
 * Keeps the rows of `table` that `where` holds for, for `account`. Whoever calls it deletes them.
 * `table` and `where` are always ours, never from a request.
 */
export function keepAside(
	sql: SqlStorage,
	account: string,
	table: string,
	where: string,
	...values: SqlStorageValue[]
): void {
	for (const row of sql.exec<Row>(`SELECT * FROM ${table} WHERE ${where}`, ...values).toArray()) {
		sql.exec(
			'INSERT INTO set_aside (account, place, held) VALUES (?, ?, ?)',
			account,
			table,
			JSON.stringify(row)
		);
	}
}

/** Keeps those rows and takes them out of `table`. */
export function setAside(
	sql: SqlStorage,
	account: string,
	table: string,
	where: string,
	...values: SqlStorageValue[]
): void {
	keepAside(sql, account, table, where, ...values);
	sql.exec(`DELETE FROM ${table} WHERE ${where}`, ...values);
}

/**
 * Puts back everything kept for `account`, over what may stand in its place by now. Answers with
 * the rows, each with its table.
 */
export function bringBack(sql: SqlStorage, account: string): { place: string; row: Row }[] {
	const rows = sql
		.exec<{ place: string; held: string }>(
			'SELECT place, held FROM set_aside WHERE account = ? ORDER BY id',
			account
		)
		.toArray()
		.map(({ place, held }) => ({ place, row: JSON.parse(held) as Row }));
	for (const { place, row } of rows) {
		const names = Object.keys(row);
		// Nobody's: a deleted forum post kept only for what is under it, if it isn't there.
		sql.exec(
			`INSERT OR ${row.account === null ? 'IGNORE' : 'REPLACE'} INTO ${place} (${names.join(', ')})
			 VALUES (${names.map(() => '?').join(', ')})`,
			...Object.values(row)
		);
	}
	sql.exec('DELETE FROM set_aside WHERE account = ?', account);
	return rows;
}

/** `account` is gone for good: what was kept for it, and what names it in what others left here. */
export function dropAside(sql: SqlStorage, account: string): void {
	sql.exec(
		`DELETE FROM set_aside WHERE account = ?1
		 OR EXISTS (SELECT 1 FROM json_each(held) WHERE value = ?1)`,
		account
	);
}
