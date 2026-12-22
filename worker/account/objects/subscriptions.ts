/**
 * An account's paid subscriptions, one row each (src/lib/core/payments/subscriptions.ts). Only
 * what the provider said last is kept: no card, name, address or amount.
 */
import type { SubscriptionState } from '../../../src/lib/core/payments/payment-provider.ts';
import type { KeptSubscription } from '../../../src/lib/core/payments/subscriptions.ts';

export const SUBSCRIPTION_TABLE = `
	CREATE TABLE IF NOT EXISTS subscription (
		provider TEXT NOT NULL,
		id TEXT NOT NULL,
		plan TEXT NOT NULL,
		state TEXT NOT NULL,
		paid_until INTEGER NOT NULL,
		cancels INTEGER NOT NULL,
		customer_id TEXT,
		asked_at INTEGER NOT NULL,
		PRIMARY KEY (provider, id)
	);
`;

export function readSubscriptions(sql: SqlStorage): KeptSubscription[] {
	return sql
		.exec<{
			provider: string;
			id: string;
			plan: string;
			state: string;
			paid_until: number;
			cancels: number;
			customer_id: string | null;
		}>(
			'SELECT provider, id, plan, state, paid_until, cancels, customer_id FROM subscription ORDER BY paid_until DESC'
		)
		.toArray()
		.map((row) => ({
			provider: row.provider,
			id: row.id,
			plan: row.plan,
			state: row.state as SubscriptionState,
			paidUntil: row.paid_until,
			cancels: row.cancels === 1,
			customerId: row.customer_id ?? undefined
		}));
}

/** Keeps the subscription unless an answer asked for later is already kept. */
export function writeSubscription(sql: SqlStorage, kept: KeptSubscription, askedAt: number): void {
	sql.exec(
		`INSERT INTO subscription (provider, id, plan, state, paid_until, cancels, customer_id, asked_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT (provider, id) DO UPDATE SET plan = excluded.plan, state = excluded.state,
		   paid_until = excluded.paid_until, cancels = excluded.cancels,
		   customer_id = excluded.customer_id, asked_at = excluded.asked_at
		 WHERE excluded.asked_at >= subscription.asked_at`,
		kept.provider,
		kept.id,
		kept.plan,
		kept.state,
		kept.paidUntil,
		kept.cancels ? 1 : 0,
		kept.customerId ?? null,
		askedAt
	);
}
