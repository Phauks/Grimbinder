/** How many times an account asked the Helper this month (`helper_asks`, user-tables.ts). */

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

/** A new month starts from none. */
function keep(sql: SqlStorage, month: string, asked: number): void {
	sql.exec('INSERT OR REPLACE INTO helper_asks (id, month, asked) VALUES (1, ?, ?)', month, asked);
}

/** Counts one ask before it is made; false once `most` are used up. */
export function takeHelperAsk(sql: SqlStorage, month: string, most: number): boolean {
	const asked = helperAsked(sql, month);
	if (asked >= most) return false;
	keep(sql, month, asked + 1);
	return true;
}

/** Gives back an ask that got no answer. */
export function returnHelperAsk(sql: SqlStorage, month: string): void {
	keep(sql, month, Math.max(0, helperAsked(sql, month) - 1));
}
