/** What admins decided about an account, in its own storage (core/protocol/account/notices.ts). */
import type { GivenPlan } from '../../../src/lib/core/payments/given-plan.ts';
import type { AccountUser } from '../../../src/lib/core/protocol/account/account-protocol.ts';
import type {
	AccountNotice,
	NewNotice,
	Suspension
} from '../../../src/lib/core/protocol/account/notices.ts';

import { giftsOf } from './gifts.ts';
import { onPlans } from './plan-people.ts';
import { givePromo, promoMarks, promoProOf } from './promo-gifts.ts';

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
	-- A player group's license the account holds (friends/licenses.ts), by the group's code.
	CREATE TABLE IF NOT EXISTS group_license (
		code TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		until INTEGER,
		reason TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	-- The plans friends pay for and share with it (friends/shared-plan.ts), by who pays.
	CREATE TABLE IF NOT EXISTS shared_plan (
		payer_id TEXT PRIMARY KEY,
		until INTEGER NOT NULL,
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
	| { license: GivenPlan & { code: string; group: string } }
	/** The code of the group whose license it no longer holds. */
	| { unlicense: string }
	/** It has a place on `payer`'s plan, paid for until then. */
	| { share: { payer: string; until: number; at: number } }
	| { unshare: string }
	| { tell: NewNotice }
	| { seen: number };

/** The account's suspension and the Pro it was given, unless over, and what it wasn't told yet. */
export function moderationOf(
	sql: SqlStorage,
	now: number
): Pick<AccountUser, 'suspended' | 'given' | 'onPlan' | 'gift' | 'codePro' | 'marks' | 'notices'> {
	const suspended = sql
		.exec<Suspension & Record<string, SqlStorageValue>>(
			'SELECT until, rule, reason, at FROM suspension WHERE until IS NULL OR until > ?',
			now
		)
		.toArray()[0];
	for (const table of ['given_plan', 'group_license', 'shared_plan'])
		sql.exec(`DELETE FROM ${table} WHERE until <= ?`, now);
	const { running, waiting } = giftsOf(sql, now);
	const promo = promoProOf(sql, now);
	const marks = promoMarks(sql, now);
	// Its own first, then a code's, a friend's gift, a place on a friend's plan and a group's, which go on
	// after them; of two alike, the one that lasts longer.
	const [shared] = onPlans(sql);
	const [own, license] = [
		'SELECT until, reason, at FROM given_plan',
		'SELECT until, reason, at, name AS "group" FROM group_license ORDER BY until IS NULL DESC, until DESC'
	].map(
		(query): GivenPlan | undefined =>
			sql.exec<GivenPlan & Record<string, SqlStorageValue>>(query).toArray()[0]
	);
	const given =
		own ??
		promo.running ??
		running ??
		(shared && { ...shared, reason: '', shared: true as const }) ??
		license;
	const notices = sql
		.exec<{ id: number; body: string }>('SELECT id, body FROM notice ORDER BY id')
		.toArray()
		.map(({ id, body }): AccountNotice => ({ ...(JSON.parse(body) as NewNotice), id }));
	return {
		...(suspended && { suspended }),
		...(given && { given }),
		...(shared && { onPlan: { from: shared.from } }),
		...(waiting && { gift: waiting }),
		...(promo.waiting && { codePro: promo.waiting }),
		...(marks.length && { marks }),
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
	} else if ('takeBack' in change) {
		sql.exec('DELETE FROM given_plan');
		givePromo(sql, { takeBack: Date.now() }, () => {});
	} else if ('license' in change) {
		const { code, group, until, reason, at } = change.license;
		sql.exec(
			'INSERT OR REPLACE INTO group_license (code, name, until, reason, at) VALUES (?, ?, ?, ?, ?)',
			code,
			group,
			until,
			reason,
			at
		);
	} else if ('unlicense' in change)
		sql.exec('DELETE FROM group_license WHERE code = ?', change.unlicense);
	else if ('share' in change) {
		const { payer, until, at } = change.share;
		sql.exec(
			'INSERT OR REPLACE INTO shared_plan (payer_id, until, at) VALUES (?, ?, ?)',
			payer,
			until,
			at
		);
	} else if ('unshare' in change)
		sql.exec('DELETE FROM shared_plan WHERE payer_id = ?', change.unshare);
	else if ('tell' in change)
		sql.exec('INSERT INTO notice (body) VALUES (?)', JSON.stringify(change.tell));
	else sql.exec('DELETE FROM notice WHERE id = ?', change.seen);
}
