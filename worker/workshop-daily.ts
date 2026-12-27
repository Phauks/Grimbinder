/**
 * What each Workshop item gained each day, a row an item, a version and a day: the Trending chart's
 * last week (Trevor, 2026-12-23: apart from how long an item has been in the Workshop) and its
 * creator's numbers (Trevor, 2026-12-25). Only counts are kept, with no account behind any.
 */
import { DAY, TRENDING_DAYS } from '../src/lib/core/workshop/workshop-charts.ts';
import {
	dayName,
	type ItemNumbers,
	type NumbersDay,
	type WorkshopNumbers
} from '../src/lib/core/workshop/workshop-numbers.ts';
import type { WorkshopItem } from '../src/lib/core/workshop/workshop.ts';

export const DAILY_TABLE = `
	DROP TABLE IF EXISTS lately;
	CREATE TABLE IF NOT EXISTS daily (
		item TEXT NOT NULL,
		day INTEGER NOT NULL,
		version INTEGER NOT NULL,
		added INTEGER NOT NULL DEFAULT 0,
		updates INTEGER NOT NULL DEFAULT 0,
		favourites INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (item, day, version)
	);
	CREATE INDEX IF NOT EXISTS daily_day ON daily (day);
`;

const today = () => Math.floor(Date.now() / DAY);

function addToday(
	sql: SqlStorage,
	item: string,
	version: number,
	what: 'added' | 'updates' | 'favourites',
	by: 1 | -1
): void {
	sql.exec(
		`INSERT INTO daily (item, day, version, ${what}) VALUES (?, ?, ?, ?)
			ON CONFLICT (item, day, version) DO UPDATE SET ${what} = ${what} + excluded.${what}`,
		item,
		today(),
		version,
		by
	);
}

/** One download of a version; `held` when the device already had the item, so it is an update. */
export function countDownload(sql: SqlStorage, item: string, version: number, held: boolean): void {
	sql.exec('UPDATE item SET downloads = downloads + 1 WHERE id = ?', item);
	addToday(sql, item, version, held ? 'updates' : 'added', 1);
}

/** A favourite added, or with -1 taken away; it is the item's, so of no version. */
function countFavourite(sql: SqlStorage, item: string, by: 1 | -1 = 1): void {
	sql.exec('UPDATE item SET favourites = favourites + ? WHERE id = ?', by, item);
	addToday(sql, item, 0, 'favourites', by);
}

/** Adds or takes away an account's favourite, counted once. */
export function setFavourite(sql: SqlStorage, account: string, item: string, on: boolean): void {
	const had =
		sql.exec('SELECT 1 FROM favourite WHERE account = ? AND item = ?', account, item).toArray()
			.length > 0;
	if (on && !had) {
		sql.exec('INSERT INTO favourite (account, item) VALUES (?, ?)', account, item);
		countFavourite(sql, item);
	} else if (!on && had) {
		sql.exec('DELETE FROM favourite WHERE account = ? AND item = ?', account, item);
		countFavourite(sql, item, -1);
	}
}

/** A deleted account's favourites go, and stop counting. */
export function forgetFavourites(sql: SqlStorage, account: string): void {
	const favourited = sql
		.exec<{ item: string }>('SELECT item FROM favourite WHERE account = ?', account)
		.toArray();
	for (const { item } of favourited) countFavourite(sql, item, -1);
	sql.exec('DELETE FROM favourite WHERE account = ?', account);
}

/** Says on each item what it gained in the last week, where it gained anything. */
export function withLately(sql: SqlStorage, items: WorkshopItem[]): WorkshopItem[] {
	const gained = new Map(
		sql
			.exec<{ item: string; downloads: number; favourites: number }>(
				`SELECT item, SUM(added + updates) AS downloads, MAX(SUM(favourites), 0) AS favourites
					FROM daily WHERE day > ? GROUP BY item`,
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

/** The numbers of these items, in their order, with every day counted for each. */
export function numbersOf(sql: SqlStorage, items: readonly WorkshopItem[]): WorkshopNumbers {
	const { first } = sql.exec<{ first: number | null }>('SELECT MIN(day) AS first FROM daily').one();
	const daysOf = (id: string): NumbersDay[] =>
		sql
			.exec<{
				day: number;
				version: number;
				added: number;
				updates: number;
				favourites: number;
			}>(
				`SELECT day, version, added, updates, favourites FROM daily
					WHERE item = ? ORDER BY day, version`,
				id
			)
			.toArray()
			.map((row) => [row.day, row.version, row.added, row.updates, row.favourites]);
	return {
		...(first === null ? {} : { since: dayName(first) }),
		items: items.map(({ id, kind, name, downloads }): ItemNumbers => ({
			id,
			kind,
			name,
			downloads,
			days: daysOf(id)
		}))
	};
}
