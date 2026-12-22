/**
 * Paid subscriptions (Trevor, 2026-12-22: "port and seam a payment system", Stripe first).
 * The app never names a payment company: it asks a provider through this port, and each company
 * is an adapter behind it (worker/payments/adapters/), picked by the Worker's settings.
 *
 * What every adapter must promise, so that companies as different as Stripe (sends its state
 * with each event) and Helcim (sends only a transaction's id) both fit:
 * - people pay on a page the provider or its adapter serves, so no card number reaches us;
 * - a notice only says "look at this subscription again". Notices come late, twice and out of
 *   order (docs.stripe.com/webhooks#event-ordering), so what a subscription is worth always
 *   comes from `find`, never from the notice;
 * - what a plan costs, and in which currency, is set at the provider. The app knows plans by name.
 */

/**
 * - `waiting`: nothing paid yet, or paused; it may still start.
 * - `active`: paid.
 * - `late`: a renewal failed and the provider is still trying the card.
 * - `ended`: over for good.
 */
export type SubscriptionState = 'waiting' | 'active' | 'late' | 'ended';

/** A subscription as its provider has it now. */
export interface FoundSubscription {
	id: string;
	/** The account it was bought for; undefined when it is not one of ours. */
	accountId: string | undefined;
	/** Our name for the plan. */
	plan: string;
	state: SubscriptionState;
	/** When the time paid for runs out (ms since 1970). */
	paidUntil: number;
	/** It stops at `paidUntil` instead of renewing. */
	cancels: boolean;
	/** Who pays, by the provider's own id, for `managePage`. */
	customerId: string | undefined;
}

export interface CheckoutOrder {
	accountId: string;
	/** One of the provider's `plans`. */
	plan: string;
	/** Where the provider sends the person afterwards, paid or not. */
	returnTo: string;
}

/** What a provider's message turned out to be. */
export type Notice =
	/** Not signed by the provider: refused. */
	| { genuine: false }
	/** Signed; `subscriptionId` is missing when it is about something else. */
	| { genuine: true; subscriptionId?: string };

export interface PaymentProvider {
	/**
	 * Kept with each subscription, so one bought through an earlier provider still renews and
	 * cancels there after a switch. Ends in `-test` when no real money moves (`isTestProvider`).
	 */
	readonly id: string;
	/** The plans on sale, by our names. */
	readonly plans: readonly string[];
	/** Starts a purchase and answers with the address of the page to pay on. */
	checkout(order: CheckoutOrder): Promise<string>;
	/** Checks a message sent to us, from its headers and its body exactly as it arrived. */
	readNotice(headers: Headers, body: string, now: number): Promise<Notice>;
	/** The subscription as it is now; undefined when the provider has none by that id. */
	find(subscriptionId: string): Promise<FoundSubscription | undefined>;
	/** Stops renewing at the end of the time paid for, or ends it now. Done already is fine. */
	cancel(subscriptionId: string, when: 'period-end' | 'now'): Promise<void>;
	/** A page to change the card or see receipts, from a provider that has one. */
	managePage?(customerId: string, returnTo: string): Promise<string>;
}

/** Whether a provider only pretends to take money: a sandbox, or the practice provider. */
export function isTestProvider(id: string): boolean {
	return id.endsWith('-test');
}
