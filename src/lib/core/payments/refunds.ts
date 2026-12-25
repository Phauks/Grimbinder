/**
 * What comes back when someone ends a paid plan early (Trevor, 2026-12-22: "14 days, plus unused
 * yearly months"). Any payment, a renewal too, comes back in full for 14 days. After that a plan
 * paid for by the year gives back the whole months left, and one paid by the month nothing.
 * Whatever was paid counts, so sales tax and covered fees come back with it.
 */
import type { LastPayment, PaymentProvider } from './payment-provider.ts';
import { refresh, type KeptSubscription, type SubscriptionStore } from './subscriptions.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long after a payment all of it comes back. */
export const FULL_REFUND_DAYS = 14;

/** What would come back now, and the sum behind it, in the currency's smallest unit. */
export interface RefundQuote {
	paidAt: number;
	paid: number;
	/** Three letters, such as `USD`. */
	currency: string;
	/** Given back already. */
	refunded: number;
	/** Missing while all of it comes back. A month that has begun counts as used. */
	months?: { used: number; of: number };
	/** What comes back: `paid`, less the months used, less `refunded`; never under nothing. */
	back: number;
}

export function refundQuote(payment: LastPayment, now: number): RefundQuote {
	const { paidAt, paid, currency, refunded, from, until } = payment;
	const sum = { paidAt, paid, currency, refunded };
	// The day it was paid doesn't count, and the last one counts to its end in every time zone.
	if (now < paidAt + (FULL_REFUND_DAYS + 1) * DAY_MS) return { ...sum, back: paid - refunded };
	const of = Math.max(1, Math.round((until - from) / (30.44 * DAY_MS)));
	const used = Math.min(of, monthsBegun(from, now));
	const owed = Math.round((paid * (of - used)) / of);
	return { ...sum, months: { used, of }, back: Math.max(0, owed - refunded) };
}

/** How many months have begun since `from`, each starting on its day of the month. */
function monthsBegun(from: number, now: number): number {
	let months = 0;
	while (monthsAfter(from, months) <= now) months++;
	return months;
}

/** The same day of the month, `months` later. */
export function monthsAfter(from: number, months: number): number {
	const date = new Date(from);
	const day = date.getUTCDate();
	date.setUTCDate(1);
	date.setUTCMonth(date.getUTCMonth() + months);
	// The 31st is the last day of a shorter month.
	const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
	return date.setUTCDate(Math.min(day, last));
}

/** What ending `subscription` now would give back; undefined when nothing was ever paid for it. */
export async function quoteFor(
	provider: PaymentProvider,
	subscription: KeptSubscription,
	now: number
): Promise<RefundQuote | undefined> {
	const payment = await provider.lastPayment(subscription.id);
	return payment && refundQuote(payment, now);
}

/**
 * Gives back what is owed and ends the plan now. False, with nothing done, when that isn't
 * `shown`, the amount the person agreed to: a month can begin while they look at it.
 */
export async function refundAndEnd(
	provider: PaymentProvider,
	subscription: KeptSubscription,
	store: SubscriptionStore,
	shown: number,
	now: number
): Promise<boolean> {
	const payment = await provider.lastPayment(subscription.id);
	const back = payment ? refundQuote(payment, now).back : 0;
	if (back !== shown) return false;
	// The money first: broken off after it, the plan is still there to end on the next try, which
	// owes nothing more. The other way round, the plan would be gone and the money still owed.
	if (payment && back > 0) await provider.refund(payment, back);
	await provider.cancel(subscription.id, 'now');
	await refresh(provider, subscription.id, () => store);
	return true;
}
