/**
 * Who has which achievements (src/lib/core/workshop/workshop-achievements.ts), tables of the
 * Workshop object (worker/workshop.ts): only for accounts that chose to be counted, only for sets
 * everyone can find, and only which ones, without dates or games. A nightly copy leaves all of
 * this out, so what an account takes back is gone at once.
 */
import { readAchievementSet } from '../src/lib/core/achievements/achievement-set.ts';
import {
	type AchievementStats,
	type Counted,
	type CountedSets,
	type CountRequest,
	type SetShares,
	shareOf,
	MIN_SHARING
} from '../src/lib/core/workshop/workshop-achievements.ts';
import { DAY } from '../src/lib/core/workshop/workshop-charts.ts';

export const COUNT_TABLES = `
	CREATE TABLE IF NOT EXISTS achievement_sharer (
		account TEXT PRIMARY KEY,
		since INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS achievement_got (
		account TEXT NOT NULL,
		item TEXT NOT NULL,
		got TEXT NOT NULL,
		PRIMARY KEY (account, item)
	);
	CREATE INDEX IF NOT EXISTS achievement_got_item ON achievement_got (item);
	CREATE TABLE IF NOT EXISTS achievement_share (
		item TEXT PRIMARY KEY,
		day INTEGER NOT NULL,
		shares TEXT NOT NULL
	);
`;

/** A set everyone can find in Search: nobody is counted for any other. */
const PUBLIC_SETS = `SELECT id FROM item WHERE kind = 'achievements' AND listed = 1 AND hidden = 0`;

const isPublicSet = (sql: SqlStorage, item: string): boolean =>
	sql.exec(`${PUBLIC_SETS} AND id = ?`, item).toArray().length > 0;

/** When an account chose to be counted; null while it isn't. */
function countedSince(sql: SqlStorage, account: string): number | null {
	return (
		sql
			.exec<{ since: number }>('SELECT since FROM achievement_sharer WHERE account = ?', account)
			.toArray()[0]?.since ?? null
	);
}

function countedSets(sql: SqlStorage, account: string): CountedSets {
	const rows = sql.exec<{ item: string; got: string }>(
		'SELECT item, got FROM achievement_got WHERE account = ? ORDER BY item',
		account
	);
	return Object.fromEntries(rows.toArray().map(({ item, got }) => [item, JSON.parse(got)]));
}

function startCounting(sql: SqlStorage, account: string, now: number): void {
	sql.exec('INSERT OR IGNORE INTO achievement_sharer (account, since) VALUES (?, ?)', account, now);
}

/**
 * A counted account has these sets and no other, each with what it was counted with before too: a
 * device that holds fewer of the account's games takes nothing away. Nothing is kept for an
 * account that isn't counted.
 */
function setCounted(sql: SqlStorage, account: string, sets: CountedSets): void {
	if (countedSince(sql, account) === null) return;
	const before = countedSets(sql, account);
	for (const item of Object.keys(before)) {
		if (!Object.hasOwn(sets, item)) {
			sql.exec('DELETE FROM achievement_got WHERE account = ? AND item = ?', account, item);
		}
	}
	for (const [item, ids] of Object.entries(sets)) {
		const had = Object.hasOwn(before, item) ? before[item] : undefined;
		const got = [...new Set([...(had ?? []), ...ids])].sort();
		if (had?.length === got.length || !isPublicSet(sql, item)) continue;
		sql.exec(
			'INSERT OR REPLACE INTO achievement_got (account, item, got) VALUES (?, ?, ?)',
			account,
			item,
			JSON.stringify(got)
		);
	}
}

/** What an account is counted with, and since when. */
export const countedOf = (sql: SqlStorage, account: string): Counted & { sets: CountedSets } => ({
	since: countedSince(sql, account),
	sets: countedSets(sql, account)
});

/** An account that turned it off, or is deleted, leaves nothing behind. */
export function stopCounting(sql: SqlStorage, account: string): void {
	sql.exec('DELETE FROM achievement_got WHERE account = ?', account);
	sql.exec('DELETE FROM achievement_sharer WHERE account = ?', account);
}

/** Counts an account's achievements, changes what it has, or deletes all of it. */
export function changeCount(
	sql: SqlStorage,
	account: string,
	change: CountRequest,
	now: number
): Counted {
	if (change.count === 'stop') stopCounting(sql, account);
	else {
		if (change.count === 'start') startCounting(sql, account, now);
		setCounted(sql, account, change.sets);
	}
	return { since: countedSince(sql, account) };
}

/** An item taken down, or shared privately from now on, counts nobody. */
export function dropCounts(sql: SqlStorage, item: string): void {
	sql.exec('DELETE FROM achievement_got WHERE item = ?', item);
	sql.exec('DELETE FROM achievement_share WHERE item = ?', item);
}

/** Nobody stays counted for a set that not everyone can find any more. */
export function dropPrivateCounts(sql: SqlStorage, item: string): void {
	const listed = sql.exec('SELECT 1 FROM item WHERE id = ? AND listed = 1', item).toArray();
	if (listed.length === 0) dropCounts(sql, item);
}

/**
 * A public set's shares, worked out the first time anyone asks on a day and kept until the next,
 * so nobody can watch them move as one person joins. `readFile` gives the set's newest file: only
 * the achievements it has are counted.
 */
async function sharesOf(
	sql: SqlStorage,
	item: string,
	now: number,
	readFile: () => Promise<unknown>
): Promise<SetShares> {
	if (!isPublicSet(sql, item)) return {};
	const today = Math.floor(now / DAY);
	const kept = () =>
		sql
			.exec<{ shares: string }>(
				'SELECT shares FROM achievement_share WHERE item = ? AND day = ?',
				item,
				today
			)
			.toArray()[0]?.shares;
	const known = kept();
	if (known !== undefined) return JSON.parse(known);
	const read = readAchievementSet(await readFile());
	// Someone else's request may have finished, or the set gone, while the file was read.
	const since = kept();
	if (since !== undefined) return JSON.parse(since);
	if (!read.ok || !isPublicSet(sql, item)) return {};
	const { people } = sql
		.exec<{ people: number }>('SELECT COUNT(*) AS people FROM achievement_got WHERE item = ?', item)
		.one();
	const shares: SetShares = {};
	if (people >= MIN_SHARING) {
		const having = new Map(
			sql
				.exec<{ id: string; have: number }>(
					`SELECT value AS id, COUNT(*) AS have FROM achievement_got, json_each(got)
						WHERE item = ? GROUP BY value`,
					item
				)
				.toArray()
				.map(({ id, have }) => [id, have])
		);
		for (const { id } of read.set.achievements) {
			const share = shareOf(having.get(id) ?? 0, people);
			if (share) shares[id] = share;
		}
	}
	sql.exec(
		'INSERT OR REPLACE INTO achievement_share (item, day, shares) VALUES (?, ?, ?)',
		item,
		today,
		JSON.stringify(shares)
	);
	return shares;
}

/** The shares of these sets, and whether `account` is counted. `fileOf` gives a set's newest file. */
export async function statsOf(
	sql: SqlStorage,
	items: readonly string[],
	account: string | undefined,
	now: number,
	fileOf: (item: string) => Promise<unknown>
): Promise<AchievementStats> {
	const shares: AchievementStats['shares'] = {};
	for (const item of items) {
		const set = await sharesOf(sql, item, now, () => fileOf(item));
		if (Object.keys(set).length > 0) shares[item] = set;
	}
	return { shares, since: account === undefined ? null : countedSince(sql, account) };
}
