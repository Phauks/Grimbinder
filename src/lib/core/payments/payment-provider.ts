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
 * - what a plan costs, and in which currency, is set at the provider. The app knows plans by name
 *   and reads their prices from `offers`.
 */
import type { CoveredPrice } from './covered-fees.ts';
import type { FoundGift } from './gifts.ts';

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
	/** When the time paid for, or free in a trial, runs out (ms since 1970). */
	paidUntil: number;
	/** Nothing was ever paid: its free trial runs, or the payment after it is failing (`late`). */
	trial: boolean;
	/** It stops at `paidUntil` instead of renewing. */
	cancels: boolean;
	/** It is paid at the price that covers the payment fees (covered-fees.ts). */
	coversFees: boolean;
	/** Who pays, by the provider's own id, for `managePage`. */
	customerId: string | undefined;
}

/** A plan on sale, with what it costs before any sales tax. */
export interface PlanOffer {
	/** Our name for the plan. */
	plan: string;
	/** In the currency's smallest unit (cents). */
	amount: number;
	/** Three letters, such as `USD`. */
	currency: string;
	every: 'month' | 'year';
	/** The price that covers the payment fees too; missing when this plan has none. */
	covering?: CoveredPrice;
}

/** The newest payment taken for a subscription, for giving it back (refunds.ts). */
export interface LastPayment {
	/** The provider's own id for it. */
	id: string;
	paidAt: number;
	/** All that was paid, sales tax included, in the currency's smallest unit (cents). */
	paid: number;
	/** Three letters, such as `USD`. */
	currency: string;
	/**
	 * How much of it has gone back already, whoever sent it. All of it while the person disputes
	 * it with their bank: the bank decides then, and must not pay it back a second time.
	 */
	refunded: number;
	/** The time it paid for (ms since 1970). */
	from: number;
	until: number;
}

export interface CheckoutOrder {
	accountId: string;
	/** One of the provider's `plans`. */
	plan: string;
	/** Buy it at its `covering` price. Throws when it has none. */
	coversFees: boolean;
	/** Days that cost nothing before the first payment (trials.ts). A card is asked for all the same. */
	freeDays?: number;
	/** Where the provider sends the person afterwards, paid or not. */
	returnTo: string;
}

/** One payment for some months of Pro for someone else (gifts.ts). */
export interface GiftOrder {
	giverId: string;
	/** Our own id for it. The provider isn't told who it is for. */
	order: string;
	/** One of the provider's `plans`: paid once here, for one of its months or years. */
	plan: string;
	/** Buy it at its `covering` price. Throws when it has none. */
	coversFees: boolean;
	/** Paid instead of the plan's price, for so many months: one time support (support.ts). */
	own?: { amount: number; months: number };
	/** Where the provider sends the person once they have paid. */
	paidTo: string;
	/** And when they turn back instead. */
	returnTo: string;
}

/** What a provider's message turned out to be. */
export type Notice =
	/** Not signed by the provider: refused. */
	| { genuine: false }
	/**
	 * Signed; all are missing when it is about something else. `moneyBackId` is a payment that went
	 * back or is in dispute, a gift or not.
	 */
	| { genuine: true; subscriptionId?: string; giftId?: string; moneyBackId?: string };

export interface PaymentProvider {
	/**
	 * Kept with each subscription, so one bought through an earlier provider still renews and
	 * cancels there after a switch. Ends in `-test` when no real money moves (`isTestProvider`).
	 */
	readonly id: string;
	/** The plans on sale, by our names. */
	readonly plans: readonly string[];
	/** Those plans with their prices. */
	offers(): Promise<PlanOffer[]>;
	/** Starts a purchase and answers with the address of the page to pay on. */
	checkout(order: CheckoutOrder): Promise<string>;
	/** Checks a message sent to us, from its headers and its body exactly as it arrived. */
	readNotice(headers: Headers, body: string, now: number): Promise<Notice>;
	/** The subscription as it is now; undefined when the provider has none by that id. */
	find(subscriptionId: string): Promise<FoundSubscription | undefined>;
	/**
	 * Moves to the plan's covering price or back, from the next renewal: nothing is charged or
	 * given back now. Done already is fine.
	 */
	coverFees(subscriptionId: string, covers: boolean): Promise<void>;
	/** Stops renewing at the end of the time paid for, or ends it now. Done already is fine. */
	cancel(subscriptionId: string, when: 'period-end' | 'now'): Promise<void>;
	/**
	 * A code for the card that pays, the same whenever that card is used; undefined when the
	 * provider doesn't say, as with some wallets.
	 */
	cardOf(subscriptionId: string): Promise<string | undefined>;
	/** The newest payment that took any money; undefined when none has. */
	lastPayment(subscriptionId: string): Promise<LastPayment | undefined>;
	/** The subscription a payment was for; undefined for any other payment. */
	subscriptionOf(paymentId: string): Promise<string | undefined>;
	/**
	 * Sends `amount` of a payment back to where it came from. Asked again with the same
	 * `payment`, it gives nothing back a second time. The subscription goes on.
	 */
	refund(payment: Pick<LastPayment, 'id' | 'refunded'>, amount: number): Promise<void>;
	/** The plans as gifts: the same prices, paid once, and what covering that payment's fees adds. */
	giftOffers(): Promise<PlanOffer[]>;
	/** Starts the payment for a gift and answers with the address of the page to pay on. */
	checkoutGift(order: GiftOrder): Promise<string>;
	/** The gift as it is now; undefined until it is paid for, and for any other payment. */
	findGift(paymentId: string): Promise<FoundGift | undefined>;
	/** A page to change the card or see receipts, from a provider that has one. */
	managePage?(customerId: string, returnTo: string): Promise<string>;
}

/** Whether a provider only pretends to take money: a sandbox, or the practice provider. */
export function isTestProvider(id: string): boolean {
	return id.endsWith('-test');
}
