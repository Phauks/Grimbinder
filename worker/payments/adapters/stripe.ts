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
import type {
	CheckoutOrder,
	FoundSubscription,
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
	/** Sell through Managed Payments. */
	managed: boolean;
	/** Stands in for the network in tests. */
	send?: (url: string, init: RequestInit) => Promise<Response>;
}

/** The parts of Stripe's answers read here. */
interface StripePrice {
	unit_amount: number;
	currency: string;
	recurring: { interval: string; interval_count: number };
}
interface StripeSubscription {
	id: string;
	status: string;
	customer: string | null;
	cancel_at: number | null;
	cancel_at_period_end: boolean;
	metadata: Record<string, string>;
	items: { data: { id: string; current_period_end: number; price: { id: string } }[] };
}
interface StripeInvoice {
	amount_paid: number;
	currency: string;
	status_transitions: { paid_at: number | null };
	lines: { data: { period: { start: number; end: number } }[] };
	payments?: { data: { status: string; payment: { payment_intent?: string } }[] };
}
interface StripeIntent {
	latest_charge: { amount_refunded: number; disputed: boolean } | null;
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
					every: price.recurring.interval === 'year' ? 'year' : 'month'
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

	async checkout({ accountId, plan, coversFees, returnTo }: CheckoutOrder): Promise<string> {
		const price = this.#settings.prices.get(plan)?.[coversFees ? 'covering' : 'plain'];
		if (!price) throw new Error(`stripe: no price for ${plan}`);
		const session = await this.#ask<{ url: string }>('POST', '/checkout/sessions', {
			mode: 'subscription',
			'line_items[0][price]': price,
			'line_items[0][quantity]': '1',
			// Comes back on the subscription itself, so any later answer says whose it is.
			'subscription_data[metadata][account]': accountId,
			'subscription_data[metadata][plan]': plan,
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
		const event = JSON.parse(body) as { type: string; data: { object: { id: string } } };
		// Renewing, failing to, cancelling and ending all send one of these
		// (docs.stripe.com/billing/subscriptions/webhooks).
		return event.type.startsWith('customer.subscription.')
			? { genuine: true, subscriptionId: event.data.object.id }
			: { genuine: true };
	}

	async find(subscriptionId: string): Promise<FoundSubscription | undefined> {
		const found = await this.#ask<StripeSubscription>('GET', subscriptionPath(subscriptionId));
		if (!found) return undefined;
		const item = found.items.data[0];
		return {
			id: found.id,
			accountId: found.metadata.account,
			// The price first: someone may have switched plans on Stripe's own page.
			plan: this.#sold(item?.price.id)?.plan ?? found.metadata.plan ?? '',
			state: STATES[found.status] ?? 'waiting',
			paidUntil: (item?.current_period_end ?? 0) * 1000,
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
		const intent = await this.#ask<StripeIntent>(
			'GET',
			`/payment_intents/${encodeURIComponent(id)}?expand[]=latest_charge`
		);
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

	async refund({ id, refunded }: LastPayment, amount: number): Promise<void> {
		await this.#ask(
			'POST',
			'/refunds',
			{ payment_intent: id, amount: String(amount), reason: 'requested_by_customer' },
			// Two taps at once carry the same key, and Stripe acts on it once
			// (docs.stripe.com/api/idempotent_requests).
			`refund-${id}-${refunded}`
		);
	}

	async managePage(customerId: string, returnTo: string): Promise<string> {
		const session = await this.#ask<{ url: string }>('POST', '/billing_portal/sessions', {
			customer: customerId,
			return_url: returnTo
		});
		if (!session) throw new Error('stripe: no portal for this customer');
		return session.url;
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

const subscriptionPath = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;
