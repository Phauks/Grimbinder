/**
 * When an account was last used, kept apart from its sessions because those go when they end
 * (unused-accounts.ts says what it is for).
 */
import type { AccountUse } from '../../../src/lib/core/protocol/account/unused-accounts.ts';

export const USE_TABLE = `
	CREATE TABLE IF NOT EXISTS used (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		at INTEGER NOT NULL,
		warned_at INTEGER
	);
`;

/** Signed in, or a device or API key used it. */
export function noteUse(sql: SqlStorage, now: number): void {
	sql.exec('INSERT OR REPLACE INTO used (id, at, warned_at) VALUES (1, ?, NULL)', now);
}

/** An account from before this was kept counts as used the first time it is asked about. */
export function readUse(sql: SqlStorage, now: number): AccountUse {
	sql.exec('INSERT OR IGNORE INTO used (id, at) VALUES (1, ?)', now);
	const row = sql
		.exec<{ at: number; warned_at: number | null }>('SELECT at, warned_at FROM used')
		.one();
	return { usedAt: row.at, warnedAt: row.warned_at };
}

export function noteWarned(sql: SqlStorage, now: number): void {
	sql.exec('UPDATE used SET warned_at = ?', now);
}
