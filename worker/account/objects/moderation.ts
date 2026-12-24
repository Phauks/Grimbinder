/** What admins decided about an account, in its own storage (features/account/notices.ts). */
import type { GivenPlan } from '../../../src/lib/core/payments/given-plan.ts';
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
	-- Pro given free (core/payments/given-plan.ts).
	CREATE TABLE IF NOT EXISTS given_plan (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		until INTEGER,
		reason TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	-- Each a NewNotice as JSON, until the person has read it.
	CREATE TABLE IF NOT EXISTS notice (id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL);
`;

export type Moderation =
	| { suspend: Suspension }
	| { lift: true }
	| { give: GivenPlan }
	| { takeBack: true }
	| { tell: NewNotice }
	| { seen: number };

/** The account's suspension and the Pro it was given, unless over, and what it wasn't told yet. */
export function moderationOf(
	sql: SqlStorage,
	now: number
): Pick<AccountUser, 'suspended' | 'given' | 'notices'> {
	const suspended = sql
		.exec<Suspension & Record<string, SqlStorageValue>>(
			'SELECT until, rule, reason, at FROM suspension WHERE until IS NULL OR until > ?',
			now
		)
		.toArray()[0];
	sql.exec('DELETE FROM given_plan WHERE until <= ?', now);
	const given = sql
		.exec<GivenPlan & Record<string, SqlStorageValue>>('SELECT until, reason, at FROM given_plan')
		.toArray()[0];
	const notices = sql
		.exec<{ id: number; body: string }>('SELECT id, body FROM notice ORDER BY id')
		.toArray()
		.map(({ id, body }): AccountNotice => ({ ...(JSON.parse(body) as NewNotice), id }));
	return {
		...(suspended && { suspended }),
		...(given && { given }),
		...(notices.length && { notices })
	};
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
	else if ('give' in change) {
		const { until, reason, at } = change.give;
		sql.exec(
			'INSERT OR REPLACE INTO given_plan (id, until, reason, at) VALUES (1, ?, ?, ?)',
			until,
			reason,
			at
		);
	} else if ('takeBack' in change) sql.exec('DELETE FROM given_plan');
	else if ('tell' in change)
		sql.exec('INSERT INTO notice (body) VALUES (?)', JSON.stringify(change.tell));
	else sql.exec('DELETE FROM notice WHERE id = ?', change.seen);
}
