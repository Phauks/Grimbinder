/**
 * An account's paid subscriptions, one row each (src/lib/core/payments/subscriptions.ts). Only
 * what the provider said last is kept: no card, name, address or amount.
 */
import type { SubscriptionState } from '../../../src/lib/core/payments/payment-provider.ts';
import type { KeptSubscription } from '../../../src/lib/core/payments/subscriptions.ts';
import type { TrialYes } from '../../../src/lib/core/payments/trials.ts';

const TABLE = `
	CREATE TABLE IF NOT EXISTS subscription (
		provider TEXT NOT NULL,
		id TEXT NOT NULL,
		plan TEXT NOT NULL,
		state TEXT NOT NULL,
		paid_until INTEGER NOT NULL,
		cancels INTEGER NOT NULL,
		covers_fees INTEGER NOT NULL DEFAULT 0,
		customer_id TEXT,
		asked_at INTEGER NOT NULL,
		trial INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (provider, id)
	);
	-- What they said yes to when they last went to start a free trial.
	CREATE TABLE IF NOT EXISTS trial_yes (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		at INTEGER NOT NULL,
		plan TEXT NOT NULL,
		amount INTEGER NOT NULL,
		currency TEXT NOT NULL,
		first_payment INTEGER NOT NULL
	);
`;

export function createSubscriptions(sql: SqlStorage): void {
	sql.exec(TABLE);
	// Newer than the table itself.
	const columns = sql.exec<{ name: string }>('PRAGMA table_info(subscription)').toArray();
	for (const added of ['covers_fees', 'trial']) {
		if (!columns.some(({ name }) => name === added)) {
			sql.exec(`ALTER TABLE subscription ADD COLUMN ${added} INTEGER NOT NULL DEFAULT 0`);
		}
	}
}

export function readSubscriptions(sql: SqlStorage): KeptSubscription[] {
	return sql
		.exec<{
			provider: string;
			id: string;
			plan: string;
			state: string;
			paid_until: number;
			cancels: number;
			covers_fees: number;
			customer_id: string | null;
			trial: number;
		}>(
			'SELECT provider, id, plan, state, paid_until, cancels, covers_fees, customer_id, trial FROM subscription ORDER BY paid_until DESC'
		)
		.toArray()
		.map((row) => ({
			provider: row.provider,
			id: row.id,
			plan: row.plan,
			state: row.state as SubscriptionState,
			paidUntil: row.paid_until,
			cancels: row.cancels === 1,
			coversFees: row.covers_fees === 1,
			customerId: row.customer_id ?? undefined,
			trial: row.trial === 1
		}));
}

/** Keeps the subscription unless an answer asked for later is already kept. */
export function writeSubscription(sql: SqlStorage, kept: KeptSubscription, askedAt: number): void {
	sql.exec(
		`INSERT INTO subscription (provider, id, plan, state, paid_until, cancels, covers_fees, customer_id, asked_at, trial)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT (provider, id) DO UPDATE SET plan = excluded.plan, state = excluded.state,
		   paid_until = excluded.paid_until, cancels = excluded.cancels,
		   covers_fees = excluded.covers_fees,
		   customer_id = excluded.customer_id, asked_at = excluded.asked_at, trial = excluded.trial
		 WHERE excluded.asked_at >= subscription.asked_at`,
		kept.provider,
		kept.id,
		kept.plan,
		kept.state,
		kept.paidUntil,
		kept.cancels ? 1 : 0,
		kept.coversFees ? 1 : 0,
		kept.customerId ?? null,
		askedAt,
		kept.trial ? 1 : 0
	);
}

export function keepTrialYes(sql: SqlStorage, yes: TrialYes): void {
	sql.exec(
		'INSERT OR REPLACE INTO trial_yes (id, at, plan, amount, currency, first_payment) VALUES (1, ?, ?, ?, ?, ?)',
		yes.at,
		yes.plan,
		yes.amount,
		yes.currency,
		yes.firstPayment
	);
}

export const readTrialYes = (sql: SqlStorage): TrialYes | undefined =>
	sql
		.exec<TrialYes & Record<string, SqlStorageValue>>(
			'SELECT at, plan, amount, currency, first_payment AS firstPayment FROM trial_yes'
		)
		.toArray()[0];
