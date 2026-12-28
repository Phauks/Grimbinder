/**
 * What each account used, a number for each kind and month (core/protocol/admin/usage-protocol.ts
 * says what each means), in the one `AccountDirectory`: an admin sees every account's at once, and
 * they go with the account. They are left out of the nightly copies.
 *
 * `usage_call` ties a device's connection to our call service to the account that hosts its room,
 * until the night Cloudflare's figures for that day are added up (nightly.ts), and a week at most,
 * as the privacy page says. It never says who the device belongs to.
 */
import {
	usageMonth,
	usageMonths,
	type AccountSign,
	type CountedUse,
	type StoredUse,
	type UsageKind,
	type UsageNumbers,
	type UsageRow
} from '../../src/lib/core/protocol/admin/usage-protocol.ts';

export const USAGE_TABLES = `
	CREATE TABLE IF NOT EXISTS usage (
		month TEXT NOT NULL,
		account TEXT NOT NULL,
		kind TEXT NOT NULL,
		amount REAL NOT NULL,
		PRIMARY KEY (month, account, kind)
	) WITHOUT ROWID;
	CREATE INDEX IF NOT EXISTS usage_account ON usage (account);
	CREATE TABLE IF NOT EXISTS usage_call (
		session TEXT PRIMARY KEY,
		account TEXT NOT NULL,
		at INTEGER NOT NULL
	) WITHOUT ROWID;
	-- The last UTC day whose call data was added.
	CREATE TABLE IF NOT EXISTS usage_counted (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		day TEXT NOT NULL
	);
`;

function add(sql: SqlStorage, month: string, account: string, kind: UsageKind, amount: number) {
	sql.exec(
		`INSERT INTO usage VALUES (?, ?, ?, ?)
			ON CONFLICT (month, account, kind) DO UPDATE SET amount = amount + excluded.amount`,
		month,
		account,
		kind,
		amount
	);
}

export const addUsage = (
	sql: SqlStorage,
	account: string,
	kind: CountedUse,
	amount: number,
	now: number
): void => add(sql, usageMonth(now), account, kind, amount);

/** The bytes some accounts keep now; `all` when an account that isn't among them keeps none. */
export function setStored(
	sql: SqlStorage,
	kind: StoredUse,
	held: readonly (readonly [account: string, bytes: number])[],
	now: number,
	all = false
): void {
	const month = usageMonth(now);
	if (all) sql.exec('DELETE FROM usage WHERE month = ? AND kind = ?', month, kind);
	for (const [account, bytes] of held) {
		sql.exec('INSERT OR REPLACE INTO usage VALUES (?, ?, ?, ?)', month, account, kind, bytes);
	}
}

/** A sign looked fine to an admin when there was this much of it. */
export function clearSign(
	sql: SqlStorage,
	month: string,
	account: string,
	{ sign, amount }: AccountSign
): void {
	sql.exec(
		'INSERT OR REPLACE INTO usage VALUES (?, ?, ?, ?)',
		month,
		account,
		`cleared-${sign}`,
		amount
	);
}

/** Five days, so a night that fails never makes it more than a week. */
const CALLS_KEPT_MS = 5 * 24 * 60 * 60 * 1000;

export function noteCall(sql: SqlStorage, session: string, account: string, now: number): void {
	dropCalls(sql, now - CALLS_KEPT_MS);
	sql.exec('INSERT OR IGNORE INTO usage_call VALUES (?, ?, ?)', session, account, now);
}

/** The last day counted, `2026-12-26`. */
export function countedDay(sql: SqlStorage): string | undefined {
	return sql.exec<{ day: string }>('SELECT day FROM usage_counted').toArray()[0]?.day;
}

/**
 * Adds one whole day's call data to each room's host, and forgets the connections made before that
 * day: none is open so long. A day is added once, however often it is asked.
 */
export function countDay(
	sql: SqlStorage,
	day: string,
	sent: readonly (readonly [session: string, bytes: number])[]
): void {
	const last = countedDay(sql);
	if (last !== undefined && day <= last) return;
	const byHost = new Map<string, number>();
	for (const [session, bytes] of sent) {
		const host = sql
			.exec<{ account: string }>('SELECT account FROM usage_call WHERE session = ?', session)
			.toArray()[0]?.account;
		// Another app of ours, or a connection from before this was counted.
		if (host !== undefined) byHost.set(host, (byHost.get(host) ?? 0) + bytes);
	}
	for (const [host, bytes] of byHost) if (bytes) add(sql, day.slice(0, 7), host, 'calls', bytes);
	sql.exec('INSERT OR REPLACE INTO usage_counted VALUES (1, ?)', day);
	dropCalls(sql, Date.parse(`${day}T00:00:00Z`));
}

const dropCalls = (sql: SqlStorage, before: number) =>
	sql.exec('DELETE FROM usage_call WHERE at < ?', before);

/**
 * Every night: months past the six go, and so do connections nobody could count in time. What
 * an account's files held last month is taken over, until they are looked at again
 * (time-limits.ts looks at each account once a month).
 */
export function tidyUsage(sql: SqlStorage, now: number): void {
	sql.exec('DELETE FROM usage WHERE month < ?', usageMonths(now)[0]);
	dropCalls(sql, now - CALLS_KEPT_MS);
	sql.exec(
		`INSERT OR IGNORE INTO usage SELECT ?, account, kind, amount FROM usage
			WHERE month = ? AND kind = 'files'`,
		usageMonth(now),
		usageMonth(now, 1)
	);
}

type Row = { month: string; account: string; kind: UsageKind; amount: number };

const numbersOf = (rows: readonly Row[]): UsageNumbers =>
	Object.fromEntries(rows.map(({ kind, amount }) => [kind, amount]));

export function usageOfMonth(sql: SqlStorage, month: string): UsageRow[] {
	const rows = sql.exec<Row>('SELECT * FROM usage WHERE month = ?', month).toArray();
	return [...Map.groupBy(rows, ({ account }) => account)].map(([account, its]) => ({
		account,
		numbers: numbersOf(its)
	}));
}

/** The months there is anything for, newest first. */
export const monthsWithUsage = (sql: SqlStorage): string[] =>
	sql
		.exec<{ month: string }>('SELECT DISTINCT month FROM usage ORDER BY month DESC')
		.toArray()
		.map(({ month }) => month);

/** One account's months, oldest first. */
export function usageOfAccount(
	sql: SqlStorage,
	account: string
): { month: string; numbers: UsageNumbers }[] {
	const rows = sql
		.exec<Row>('SELECT * FROM usage WHERE account = ? ORDER BY month', account)
		.toArray();
	return [...Map.groupBy(rows, ({ month }) => month)].map(([month, its]) => ({
		month,
		numbers: numbersOf(its)
	}));
}

/** The account is gone, and with it the connections in its rooms: their data is left uncounted. */
export function forgetUsage(sql: SqlStorage, account: string): void {
	sql.exec('DELETE FROM usage WHERE account = ?', account);
	sql.exec('DELETE FROM usage_call WHERE account = ?', account);
}
