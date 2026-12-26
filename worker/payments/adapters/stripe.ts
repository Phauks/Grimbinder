/**
 * Stripe behind the payment port (src/lib/core/payments/payment-provider.ts): its hosted
 * Checkout and customer portal, so no card number or Stripe script ever touches our pages.
 * Plain HTTP calls: the few we make don't need Stripe's library.
 *
 * With `managed`, Stripe is the seller of record and files the sales tax itself
 * (docs.stripe.com/payments/managed-payments/how-it-works). A subscription can't be moved to
 * that later, only bought that way (docs.stripe.com/payments/managed-payments/update-checkout).
 */
import { coverFees, type PaymentFees } from '../../../src/lib/core/payments/covered-fees.ts';
import { PAID_HASH } from '../../../src/lib/core/payments/payments-api.ts';
import { canGive, type FoundGift } from '../../../src/lib/core/payments/gifts.ts';
import type {
	CheckoutOrder,
	FoundSubscription,
	GiftOrder,
	LastPayment,
	Notice,
	PaymentProvider,
	PlanOffer,
	SubscriptionState
} from '../../../src/lib/core/payments/payment-provider.ts';

const API = 'https://api.stripe.com/v1';
/** Pinned, so a new default version never changes the answers under us. */
const API_VERSION = '2026-12-16.endive';
/** Stripe's own libraries refuse a signature older than this (docs.stripe.com/webhooks). */
const NOTICE_AGE_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 10_000;

/** What a gift's payment carries at Stripe, by which it is known again. */
const GIFT_FROM = 'gift_from';
const GIFT_ORDER = 'gift_order';
const GIFT_MONTHS = 'gift_months';

/** docs.stripe.com/api/subscriptions/object: `status`. */
const STATES: Record<string, SubscriptionState> = {
	incomplete: 'waiting',
	paused: 'waiting',
	// Stripe stopped trying the card; paying the open invoice starts it again.
	unpaid: 'waiting',
	trialing: 'active',
	active: 'active',
	past_due: 'late',
	canceled: 'ended',
	incomplete_expired: 'ended'
};

/** Stripe's price ids for one plan. */
export interface StripePrices {
	plain: string;
	/** The same plan at the price that covers the payment fees. */
	covering?: string;
}

export interface StripeSettings {
	/** The secret or restricted API key. */
	key: string;
	/** The webhook endpoint's signing secret (`whsec_...`). */
	noticeSecret: string;
	/** Each plan's prices, by our name for it. */
	prices: ReadonlyMap<string, StripePrices>;
	/** What Stripe takes, for the sum behind the covering prices; without it none are offered. */
	fees?: PaymentFees;
	/** What it takes from one payment that isn't for a subscription. */
	giftFees?: PaymentFees;
	/** Sell through Managed Payments. */
	managed: boolean;
	/** Stands in for the network in tests. */
	send?: (url: string, init: RequestInit) => Promise<Response>;
}

/** The parts of Stripe's answers read here. */
interface StripePrice {
	unit_amount: number;
	currency: string;
	product: string;
	tax_behavior?: string;
	recurring: { interval: string; interval_count: number };
}
interface StripeSubscription {
	id: string;
	status: string;
	customer: string | null;
	trial_end: number | null;
	cancel_at: number | null;
	cancel_at_period_end: boolean;
	metadata: Record<string, string>;
	items: {
		data: {
			id: string;
			current_period_start: number;
			current_period_end: number;
			price: { id: string };
		}[];
	};
}
interface StripeCardHolder {
	default_payment_method: { card?: { fingerprint?: string | null } } | null;
}
interface StripeInvoice {
	amount_paid: number;
	currency: string;
	status_transitions: { paid_at: number | null };
	lines: { data: { period: { start: number; end: number } }[] };
	payments?: { data: { status: string; payment: { payment_intent?: string } }[] };
}
interface StripeInvoicePayment {
	invoice: { parent: { subscription_details: { subscription: string } | null } | null };
}
interface StripeIntent {
	id: string;
	status: string;
	amount_received: number;
	currency: string;
	created: number;
	metadata: Record<string, string>;
	latest_charge: { amount_refunded: number; disputed: boolean; created: number } | null;
}

export class StripePayments implements PaymentProvider {
	readonly id: string;
	readonly plans: readonly string[];
	readonly #settings: StripeSettings;
	/** Kept once read: a price's amount never changes at Stripe, only which price is used. */
	readonly #priceRead = new Map<string, StripePrice>();

	constructor(settings: StripeSettings) {
		this.#settings = settings;
		// Accounts are shared with previews, so a sandbox's subscriptions carry another id and
		// never count on the live site.
		this.id = /^[a-z]+_live_/.test(settings.key) ? 'stripe' : 'stripe-test';
		this.plans = [...settings.prices.keys()];
	}

	async offers(): Promise<PlanOffer[]> {
		return Promise.all(
			[...this.#settings.prices].map(async ([plan, prices]): Promise<PlanOffer> => {
				const [price, covering] = await Promise.all([
					this.#price(prices.plain),
					prices.covering && this.#settings.fees ? this.#price(prices.covering) : undefined
				]);
				const offer: PlanOffer = {
					plan,
					amount: price.unit_amount,
					currency: price.currency.toUpperCase(),
					every: everyOf(price)
				};
				if (!covering) return offer;
				const sum = coverFees(price.unit_amount, this.#settings.fees!);
				// People see the sum and pay Stripe's price, so one that differs is never offered.
				const same =
					covering.unit_amount === sum.total &&
					covering.currency === price.currency &&
					covering.recurring.interval === price.recurring.interval &&
					covering.recurring.interval_count === price.recurring.interval_count;
				if (same) return { ...offer, covering: sum };
				console.error(`stripe: the ${plan} price that covers the fees should be ${sum.total}`);
				return offer;
			})
		);
	}

	async checkout(order: CheckoutOrder): Promise<string> {
		const { accountId, plan, coversFees, freeDays, returnTo } = order;
		const price = this.#settings.prices.get(plan)?.[coversFees ? 'covering' : 'plain'];
		if (!price) throw new Error(`stripe: no price for ${plan}`);
		const session = await this.#ask<{ url: string }>('POST', '/checkout/sessions', {
			mode: 'subscription',
			'line_items[0][price]': price,
			'line_items[0][quantity]': '1',
			// Comes back on the subscription itself, so any later answer says whose it is.
			'subscription_data[metadata][account]': accountId,
			'subscription_data[metadata][plan]': plan,
			// Checkout asks for a card although nothing is due, unless told not to
			// (docs.stripe.com/payments/checkout/free-trials).
			...(freeDays && { 'subscription_data[trial_period_days]': String(freeDays) }),
			success_url: `${returnTo}${PAID_HASH}`,
			cancel_url: returnTo,
			...(this.#settings.managed && { 'managed_payments[enabled]': 'true' })
		});
		return session!.url;
	}

	async readNotice(headers: Headers, body: string, now: number): Promise<Notice> {
		if (!(await this.#signed(headers.get('Stripe-Signature') ?? '', body, now))) {
			return { genuine: false };
		}
		const event = JSON.parse(body) as {
			type: string;
			data: {
				object: { id: string; payment_intent?: string | null; metadata?: Record<string, string> };
			};
		};
		const { object } = event.data;
		// Paid, or its money gone back or in dispute (docs.stripe.com/api/events/types). Only a gift
		// is looked up by its payment, and `findGift` knows no other.
		if (event.type === 'payment_intent.succeeded') {
			return { genuine: true, ...(object.metadata?.[GIFT_ORDER] && { giftId: object.id }) };
		}
		if (event.type.startsWith('charge.')) {
			const id = object.payment_intent;
			return { genuine: true, ...(id && { giftId: id, moneyBackId: id }) };
		}
		// Renewing, failing to, cancelling and ending all send one of these
		// (docs.stripe.com/billing/subscriptions/webhooks).
		return event.type.startsWith('customer.subscription.')
			? { genuine: true, subscriptionId: object.id }
			: { genuine: true };
	}

	async find(subscriptionId: string): Promise<FoundSubscription | undefined> {
		const found = await this.#ask<StripeSubscription>('GET', subscriptionPath(subscriptionId));
		if (!found) return undefined;
		const item = found.items.data[0];
		// The payment due as the trial ended hasn't come through, though Stripe has begun the time it
		// is for.
		const { status, trial_end: trialEnd } = found;
		const unpaid =
			status === 'past_due' && trialEnd !== null && trialEnd === item?.current_period_start;
		const paidUntil = unpaid ? trialEnd : item?.current_period_end;
		return {
			id: found.id,
			accountId: found.metadata.account,
			// The price first: someone may have switched plans on Stripe's own page.
			plan: this.#sold(item?.price.id)?.plan ?? found.metadata.plan ?? '',
			state: STATES[status] ?? 'waiting',
			paidUntil: (paidUntil ?? 0) * 1000,
			trial: status === 'trialing' || unpaid,
			cancels: found.cancel_at_period_end || found.cancel_at !== null,
			coversFees: this.#sold(item?.price.id)?.coversFees ?? false,
			customerId: found.customer ?? undefined
		};
	}

	async coverFees(subscriptionId: string, covers: boolean): Promise<void> {
		const path = subscriptionPath(subscriptionId);
		const found = await this.#ask<StripeSubscription>('GET', path);
		const item = found?.items.data[0];
		const sold = this.#sold(item?.price.id);
		if (!item || sold?.coversFees === covers) return;
		const price = sold && this.#settings.prices.get(sold.plan)?.[covers ? 'covering' : 'plain'];
		if (!price) throw new Error('stripe: no such price for this subscription');
		await this.#ask('POST', path, {
			'items[0][id]': item.id,
			'items[0][price]': price,
			// Same renewal date, and no part charge for the days left.
			proration_behavior: 'none'
		});
	}

	async cancel(subscriptionId: string, when: 'period-end' | 'now'): Promise<void> {
		// Stripe answers 404 for one that has already ended, which `#ask` passes over.
		if (when === 'now') await this.#ask('DELETE', subscriptionPath(subscriptionId));
		else {
			await this.#ask('POST', subscriptionPath(subscriptionId), { cancel_at_period_end: 'true' });
		}
	}

	async cardOf(subscriptionId: string): Promise<string | undefined> {
		// The same for one card number whoever's it is, in one Stripe account
		// (docs.stripe.com/api/payment_methods/object, `card.fingerprint`).
		const found = await this.#ask<StripeCardHolder>(
			'GET',
			`${subscriptionPath(subscriptionId)}?expand[]=default_payment_method`
		);
		return found?.default_payment_method?.card?.fingerprint ?? undefined;
	}

	async lastPayment(subscriptionId: string): Promise<LastPayment | undefined> {
		const query = new URLSearchParams({
			subscription: subscriptionId,
			status: 'paid',
			'expand[]': 'data.payments'
		});
		// Newest first (docs.stripe.com/api/invoices/list).
		const invoices = await this.#ask<{ data: StripeInvoice[] }>('GET', `/invoices?${query}`);
		const invoice = invoices?.data.find(({ amount_paid }) => amount_paid > 0);
		const id = invoice?.payments?.data.find(({ status }) => status === 'paid')?.payment
			.payment_intent;
		if (!invoice || !id) return undefined;
		const intent = await this.#intent(id);
		const charge = intent?.latest_charge;
		const periods = invoice.lines.data.map(({ period }) => period);
		return {
			id,
			paidAt: (invoice.status_transitions.paid_at ?? 0) * 1000,
			paid: invoice.amount_paid,
			currency: invoice.currency.toUpperCase(),
			refunded: charge?.disputed ? invoice.amount_paid : (charge?.amount_refunded ?? 0),
			from: Math.min(...periods.map(({ start }) => start)) * 1000,
			until: Math.max(...periods.map(({ end }) => end)) * 1000
		};
	}

	async subscriptionOf(paymentId: string): Promise<string | undefined> {
		// docs.stripe.com/api/invoice-payment/list
		const query = new URLSearchParams({
			'payment[type]': 'payment_intent',
			'payment[payment_intent]': paymentId,
			'expand[]': 'data.invoice'
		});
		const found = await this.#ask<{ data: StripeInvoicePayment[] }>(
			'GET',
			`/invoice_payments?${query}`
		);
		return found?.data[0]?.invoice.parent?.subscription_details?.subscription;
	}

	async refund(
		{ id, refunded }: Pick<LastPayment, 'id' | 'refunded'>,
		amount: number
	): Promise<void> {
		await this.#ask(
			'POST',
			'/refunds',
			{ payment_intent: id, amount: String(amount), reason: 'requested_by_customer' },
			// Two taps at once carry the same key, and Stripe acts on it once
			// (docs.stripe.com/api/idempotent_requests).
			`refund-${id}-${refunded}`
		);
	}

	async giftOffers(): Promise<PlanOffer[]> {
		const fees = this.#settings.giftFees;
		const single = [...this.#settings.prices].filter(([plan]) => canGive(plan));
		return Promise.all(
			single.map(async ([plan, { plain }]): Promise<PlanOffer> => {
				const price = await this.#price(plain);
				return {
					plan,
					amount: price.unit_amount,
					currency: price.currency.toUpperCase(),
					every: everyOf(price),
					...(fees && { covering: coverFees(price.unit_amount, fees) })
				};
			})
		);
	}

	async checkoutGift(order: GiftOrder): Promise<string> {
		const { giverId, order: orderId, plan, coversFees, own, paidTo, returnTo } = order;
		const price = await this.#price(this.#settings.prices.get(plan)?.plain ?? '');
		const fees = coversFees ? this.#settings.giftFees : undefined;
		if (coversFees && !fees) throw new Error('stripe: no fees to cover on a gift');
		const plain = own?.amount ?? price.unit_amount;
		const amount = fees ? coverFees(plain, fees).total : plain;
		const months = own?.months ?? (everyOf(price) === 'year' ? 12 : 1);
		const taxed = price.tax_behavior && price.tax_behavior !== 'unspecified';
		const session = await this.#ask<{ url: string }>('POST', '/checkout/sessions', {
			mode: 'payment',
			// The plan's own product at its own price, only without the renewing, so nothing more has
			// to be set up at Stripe for gifts.
			'line_items[0][price_data][product]': price.product,
			'line_items[0][price_data][currency]': price.currency,
			'line_items[0][price_data][unit_amount]': String(amount),
			...(taxed && { 'line_items[0][price_data][tax_behavior]': price.tax_behavior! }),
			'line_items[0][quantity]': '1',
			[`payment_intent_data[metadata][${GIFT_FROM}]`]: giverId,
			[`payment_intent_data[metadata][${GIFT_ORDER}]`]: orderId,
			[`payment_intent_data[metadata][${GIFT_MONTHS}]`]: String(months),
			success_url: paidTo,
			cancel_url: returnTo,
			...(this.#settings.managed && { 'managed_payments[enabled]': 'true' })
		});
		return session!.url;
	}

	async findGift(paymentId: string): Promise<FoundGift | undefined> {
		const intent = await this.#intent(paymentId);
		if (intent?.status !== 'succeeded') return undefined;
		const { [GIFT_FROM]: giverId, [GIFT_ORDER]: order, [GIFT_MONTHS]: months } = intent.metadata;
		if (!giverId || !order || !months) return undefined;
		const charge = intent.latest_charge;
		return {
			id: intent.id,
			giverId,
			order,
			months: Number(months),
			paidAt: (charge?.created ?? intent.created) * 1000,
			paid: intent.amount_received,
			currency: intent.currency.toUpperCase(),
			refunded: charge?.disputed ? intent.amount_received : (charge?.amount_refunded ?? 0)
		};
	}

	async managePage(customerId: string, returnTo: string): Promise<string> {
		const session = await this.#ask<{ url: string }>('POST', '/billing_portal/sessions', {
			customer: customerId,
			return_url: returnTo
		});
		if (!session) throw new Error('stripe: no portal for this customer');
		return session.url;
	}

	#intent(id: string): Promise<StripeIntent | undefined> {
		return this.#ask('GET', `/payment_intents/${encodeURIComponent(id)}?expand[]=latest_charge`);
	}

	/** What a price id sells; undefined for one no longer in the settings. */
	#sold(price: string | undefined): { plan: string; coversFees: boolean } | undefined {
		if (!price) return undefined;
		for (const [plan, { plain, covering }] of this.#settings.prices) {
			if (price === plain || price === covering) return { plan, coversFees: price === covering };
		}
		return undefined;
	}

	async #price(id: string): Promise<StripePrice> {
		const price =
			this.#priceRead.get(id) ??
			(await this.#ask<StripePrice>('GET', `/prices/${encodeURIComponent(id)}`));
		if (!price) throw new Error('stripe: a price in the settings does not exist');
		this.#priceRead.set(id, price);
		return price;
	}

	/** One call to Stripe; undefined when it has no such thing. */
	async #ask<T>(
		method: 'GET' | 'POST' | 'DELETE',
		path: string,
		fields?: Record<string, string>,
		idempotencyKey?: string
	): Promise<T | undefined> {
		const send = this.#settings.send ?? ((url, init) => fetch(url, init));
		const response = await send(`${API}${path}`, {
			method,
			headers: {
				Authorization: `Bearer ${this.#settings.key}`,
				'Stripe-Version': API_VERSION,
				...(fields && { 'Content-Type': 'application/x-www-form-urlencoded' }),
				...(idempotencyKey && { 'Idempotency-Key': idempotencyKey })
			},
			body: fields && new URLSearchParams(fields).toString(),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (response.status === 404) return undefined;
		if (!response.ok) {
			// The code says what is wrong; the message can hold what the person typed.
			const { error } = (await response.json().catch(() => ({}))) as {
				error?: { type?: string; code?: string; param?: string };
			};
			const why = [error?.type, error?.code, error?.param].filter(Boolean).join(' ');
			throw new Error(`stripe: ${method} ${path.split(/[/?]/)[1]} ${response.status} ${why}`);
		}
		return (await response.json()) as T;
	}

	/** The `Stripe-Signature` check (docs.stripe.com/webhooks, "Verify webhook signatures manually"). */
	async #signed(header: string, body: string, now: number): Promise<boolean> {
		const entries = header.split(',').map((entry) => entry.trim().split('='));
		const at = entries.find(([name]) => name === 't')?.[1] ?? '';
		if (!/^\d+$/.test(at) || Math.abs(now - Number(at) * 1000) > NOTICE_AGE_MS) return false;
		const text = new TextEncoder();
		const key = await crypto.subtle.importKey(
			'raw',
			text.encode(this.#settings.noticeSecret),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['verify']
		);
		const signed = text.encode(`${at}.${body}`);
		for (const [name, hex] of entries) {
			// Several while a secret is being replaced. `verify` compares in constant time.
			if (name !== 'v1' || !/^[0-9a-f]{64}$/.test(hex ?? '')) continue;
			const bytes = Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
			if (await crypto.subtle.verify('HMAC', key, bytes, signed)) return true;
		}
		return false;
	}
}

const everyOf = ({ recurring }: StripePrice) =>
	recurring.interval === 'year' ? ('year' as const) : ('month' as const);

const subscriptionPath = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;
