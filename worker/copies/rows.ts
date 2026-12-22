/** Rows of a Durable Object's tables as plain data, for its nightly copy (copies.ts). */

export type Row = Record<string, SqlStorageValue>;

/** Every row of `table`; the name is always one of ours, never from a request. */
export function rowsOf(sql: SqlStorage, table: string): Row[] {
	return sql.exec<Row>(`SELECT * FROM ${table}`).toArray();
}

/**
 * Adds `rows` to `table`, leaving those already there. A column the table has no longer is
 * dropped, and one added since the copy takes its default. Returns how many were added.
 */
export function addRows(sql: SqlStorage, table: string, rows: readonly Row[]): number {
	const known = sql
		.exec<{ name: string }>(`PRAGMA table_info(${table})`)
		.toArray()
		.map((column) => column.name);
	let added = 0;
	for (const row of rows) {
		const columns = known.filter((name) => name in row);
		if (!columns.length) continue;
		const { rowsWritten } = sql.exec(
			`INSERT OR IGNORE INTO ${table} (${columns.join(', ')})
			 VALUES (${columns.map(() => '?').join(', ')})`,
			...columns.map((name) => row[name])
		);
		if (rowsWritten > 0) added++;
	}
	return added;
}
