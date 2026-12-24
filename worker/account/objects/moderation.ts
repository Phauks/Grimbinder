/** What admins decided about an account, in its own storage (features/account/notices.ts). */
import type { AccountUser } from '../../../src/lib/features/account/account-protocol.ts';
import type {
	AccountNotice,
	NewNotice,
	Suspension
} from '../../../src/lib/features/account/notices.ts';

export const MODERATION_TABLES = `
	CREATE TABLE IF NOT EXISTS suspension (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		until INTEGER,
		rule TEXT NOT NULL,
		reason TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	-- Each a NewNotice as JSON, until the person has read it.
	CREATE TABLE IF NOT EXISTS notice (id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL);
`;

export type Moderation =
	{ suspend: Suspension } | { lift: true } | { tell: NewNotice } | { seen: number };

/** The account's suspension, unless it is over, and what it wasn't told yet. */
export function moderationOf(
	sql: SqlStorage,
	now: number
): Pick<AccountUser, 'suspended' | 'notices'> {
	const suspended = sql
		.exec<Suspension & Record<string, SqlStorageValue>>(
			'SELECT until, rule, reason, at FROM suspension WHERE until IS NULL OR until > ?',
			now
		)
		.toArray()[0];
	const notices = sql
		.exec<{ id: number; body: string }>('SELECT id, body FROM notice ORDER BY id')
		.toArray()
		.map(({ id, body }): AccountNotice => ({ ...(JSON.parse(body) as NewNotice), id }));
	return { ...(suspended && { suspended }), ...(notices.length && { notices }) };
}

export function moderate(sql: SqlStorage, change: Moderation): void {
	if ('suspend' in change) {
		const { until, rule, reason, at } = change.suspend;
		sql.exec(
			'INSERT OR REPLACE INTO suspension (id, until, rule, reason, at) VALUES (1, ?, ?, ?, ?)',
			until,
			rule,
			reason,
			at
		);
	} else if ('lift' in change) sql.exec('DELETE FROM suspension');
	else if ('tell' in change)
		sql.exec('INSERT INTO notice (body) VALUES (?)', JSON.stringify(change.tell));
	else sql.exec('DELETE FROM notice WHERE id = ?', change.seen);
}
