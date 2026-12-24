/**
 * What each Workshop item gained lately, a row an item a day, for the Trending chart (Trevor,
 * 2026-12-23: apart from how long an item has been in the Workshop). Only counts are kept, and
 * days past Trending's window go; a nightly copy leaves them out.
 */
import { DAY, TRENDING_DAYS } from '../src/lib/core/workshop/workshop-charts.ts';
import type { WorkshopItem } from '../src/lib/core/workshop/workshop.ts';

export const LATELY_TABLE = `
	CREATE TABLE IF NOT EXISTS lately (
		day INTEGER NOT NULL,
		item TEXT NOT NULL,
		downloads INTEGER NOT NULL DEFAULT 0,
		favourites INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (day, item)
	);
`;

const today = () => Math.floor(Date.now() / DAY);

/** Adds to an item's count, and to what it gained today; `by` is -1 for a favourite taken away. */
export function count(
	sql: SqlStorage,
	what: 'downloads' | 'favourites',
	item: string,
	by: 1 | -1 = 1
): void {
	sql.exec(`UPDATE item SET ${what} = ${what} + ? WHERE id = ?`, by, item);
	const day = today();
	sql.exec('DELETE FROM lately WHERE day <= ?', day - TRENDING_DAYS);
	sql.exec(
		`INSERT INTO lately (day, item, ${what}) VALUES (?, ?, ?)
			ON CONFLICT (day, item) DO UPDATE SET ${what} = ${what} + excluded.${what}`,
		day,
		item,
		by
	);
}

/** A deleted account's favourites go, and stop counting. */
export function forgetFavourites(sql: SqlStorage, account: string): void {
	const favourited = sql
		.exec<{ item: string }>('SELECT item FROM favourite WHERE account = ?', account)
		.toArray();
	for (const { item } of favourited) count(sql, 'favourites', item, -1);
	sql.exec('DELETE FROM favourite WHERE account = ?', account);
}

/** Says on each item what it gained in the last week, where it gained anything. */
export function withLately(sql: SqlStorage, items: WorkshopItem[]): WorkshopItem[] {
	const gained = new Map(
		sql
			.exec<{ item: string; downloads: number; favourites: number }>(
				`SELECT item, SUM(downloads) AS downloads, MAX(SUM(favourites), 0) AS favourites
					FROM lately WHERE day > ? GROUP BY item`,
				today() - TRENDING_DAYS
			)
			.toArray()
			.map(({ item, ...lately }) => [item, lately])
	);
	return items.map((item) => {
		const lately = gained.get(item.id);
		return lately?.downloads || lately?.favourites ? { ...item, lately } : item;
	});
}
