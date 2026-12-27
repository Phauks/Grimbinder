/**
 * What admins did, as lines the ReportBox keeps for a year (report-box.ts): ids, the rule and the
 * reason, never an email address.
 */
import type { StoredLogLine } from '../src/lib/core/protocol/admin/act-protocol.ts';

export const LOG_TABLE = `CREATE TABLE IF NOT EXISTS admin_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, line TEXT NOT NULL
);`;

export function addLine(sql: SqlStorage, line: StoredLogLine): void {
	sql.exec('INSERT INTO admin_log (at, line) VALUES (?, ?)', line.at, JSON.stringify(line));
}

/** The lines, newest first: all of them, or those about one account. */
export function readLines(sql: SqlStorage, account?: string): (StoredLogLine & { id: number })[] {
	return sql
		.exec<{ id: number; line: string }>(
			`SELECT id, line FROM admin_log
			 WHERE ?1 IS NULL OR json_extract(line, '$.account') = ?1 ORDER BY id DESC`,
			account ?? null
		)
		.toArray()
		.map(({ id, line }) => ({ ...(JSON.parse(line) as StoredLogLine), id }));
}

export function dropLines(sql: SqlStorage, before: number): void {
	sql.exec('DELETE FROM admin_log WHERE at < ?', before);
}
