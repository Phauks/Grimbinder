/**
 * The usernames an account gave up lately (Trevor, 2026-12-22: "old usernames kept 90 days"), so
 * nobody else can take one and pass for its last owner. The name itself says who it is kept for
 * (AccountName `hold`); this is the account's own list of them, to free them when it is deleted.
 */
import { usernameKey } from '../../../src/lib/core/protocol/account/account-protocol.ts';

/** How long a changed username stays its last owner's. */
export const NAME_HELD_MS = 90 * 24 * 60 * 60_000;
/** The most kept for one account: past it the oldest goes, so changing names can't hoard them. */
export const MAX_OLD_NAMES = 5;

export const OLD_NAMES_TABLE = `
	CREATE TABLE IF NOT EXISTS old_username (
		key TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		until INTEGER NOT NULL
	);
`;

export interface OldName {
	name: string;
	/** When anyone may take it. */
	until: number;
}

export function oldNames(sql: SqlStorage, now: number): OldName[] {
	sql.exec('DELETE FROM old_username WHERE until <= ?', now);
	return sql
		.exec<{ name: string; until: number }>(
			'SELECT name, until FROM old_username ORDER BY until, rowid'
		)
		.toArray();
}

/** Adds a name the account gave up; returns those past the limit, to free. */
export function keepOldName(sql: SqlStorage, name: string, now: number): string[] {
	sql.exec(
		'INSERT OR REPLACE INTO old_username (key, name, until) VALUES (?, ?, ?)',
		usernameKey(name),
		name,
		now + NAME_HELD_MS
	);
	const extra = oldNames(sql, now).slice(0, -MAX_OLD_NAMES);
	for (const { name } of extra) dropOldName(sql, name);
	return extra.map(({ name }) => name);
}

/** The account took the name again. */
export function dropOldName(sql: SqlStorage, name: string): void {
	sql.exec('DELETE FROM old_username WHERE key = ?', usernameKey(name));
}
