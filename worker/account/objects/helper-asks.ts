/** How many times the account asked the Helper this month: a number and the month, never words. */
export const HELPER_ASKS_TABLE = `
	CREATE TABLE IF NOT EXISTS helper_asks (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		month TEXT NOT NULL,
		asked INTEGER NOT NULL
	);
`;

/** The last month it was asked in, for "Download my data". */
export function readHelperAsks(sql: SqlStorage): { month: string; asked: number } | undefined {
	return sql
		.exec<{ month: string; asked: number }>('SELECT month, asked FROM helper_asks')
		.toArray()[0];
}

export function helperAsked(sql: SqlStorage, month: string): number {
	return (
		sql.exec<{ asked: number }>('SELECT asked FROM helper_asks WHERE month = ?', month).toArray()[0]
			?.asked ?? 0
	);
}

/** Adds `by` to this month's count; a new month starts from none. */
export function countHelperAsk(sql: SqlStorage, month: string, by: 1 | -1): void {
	const asked = Math.max(0, helperAsked(sql, month) + by);
	sql.exec('INSERT OR REPLACE INTO helper_asks (id, month, asked) VALUES (1, ?, ?)', month, asked);
}
