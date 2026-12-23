/**
 * Stripe Connect behind the port for creators' sales (src/lib/core/payments/sales-provider.ts),
 * with direct charges (docs.stripe.com/connect/direct-charges): the sale is made in the creator's
 * own Stripe account, so its fees, refunds and disputes are theirs, and Stripe sends us our share.
 * They sign up and see their sales on Stripe's own pages.
 */
import { BOUGHT_HASH, type SellerState } from '../../../src/lib/core/payments/sales.ts';
import type {
	FoundSale,
	SaleNotice,
	SaleOrder,
	SalesProvider
} from '../../../src/lib/core/payments/sales-provider.ts';
import { StripeCalls, stripeId, type StripeCallSettings } from './stripe-calls.ts';

/** Where a creator who can be paid sees their sales, payouts and refunds. */
const DASHBOARD = 'https://dashboard.stripe.com/';

/** The parts of Stripe's answers read here. */
interface StripeSession {
	id: string;
	url: string;
	payment_status: 'paid' | 'unpaid' | 'no_payment_required';
	amount_total: number;
	currency: string;
	payment_intent: {
		id: string;
		latest_charge: { created: number; refunded: boolean; disputed: boolean } | null;
	} | null;
}
interface StripeEvent {
	type: string;
	/** The connected account it happened in (docs.stripe.com/connect/webhooks). */
	account?: string;
	data: { object: { id: string; payment_intent?: string | null } };
}

export class StripeSales implements SalesProvider {
	readonly id: string;
	/**
	 * What Stripe takes for an online card payment in the US (stripe.com/pricing, 2026-12-23).
	 * Creators elsewhere pay their own country's, so the app says "about".
	 */
	readonly fees = { rate: 0.029, fixed: 30 };
	readonly #stripe: StripeCalls;

	constructor(settings: StripeCallSettings) {
		this.#stripe = new StripeCalls(settings);
		this.id = stripeId(settings.key);
	}

	async addSeller(accountId: string): Promise<string> {
		// Without a country, they choose their own as they sign up
		// (docs.stripe.com/connect/hosted-onboarding).
		const account = await this.#stripe.ask<{ id: string }>('POST', '/accounts', {
			fields: {
				'controller[fees][payer]': 'account',
				'controller[losses][payments]': 'stripe',
				'controller[requirement_collection]': 'stripe',
				'controller[stripe_dashboard][type]': 'full'
			},
			// Two taps at once open one account.
			idempotencyKey: `seller-${accountId}`
		});
		return account!.id;
	}

	async sellerPage(sellerId: string, returnTo: string): Promise<string> {
		if ((await this.seller(sellerId)) === 'ready') return DASHBOARD;
		const link = await this.#stripe.ask<{ url: string }>('POST', '/account_links', {
			// The link works once; an old one leads back to our page, to ask for another.
			fields: {
				account: sellerId,
				type: 'account_onboarding',
				refresh_url: returnTo,
				return_url: returnTo
			}
		});
		if (!link) throw new Error('stripe: no such seller');
		return link.url;
	}

	async seller(sellerId: string): Promise<SellerState> {
		const account = await this.#stripe.ask<{ charges_enabled: boolean; payouts_enabled: boolean }>(
			'GET',
			`/accounts/${encodeURIComponent(sellerId)}`
		);
		return account?.charges_enabled && account.payouts_enabled ? 'ready' : 'checking';
	}

	async checkout(order: SaleOrder): Promise<{ id: string; url: string }> {
		const session = await this.#stripe.ask<StripeSession>('POST', '/checkout/sessions', {
			account: order.sellerId,
			fields: {
				mode: 'payment',
				'line_items[0][price_data][currency]': 'usd',
				'line_items[0][price_data][product_data][name]': order.name,
				'line_items[0][price_data][unit_amount]': String(order.amount),
				'line_items[0][quantity]': '1',
				...(order.share > 0 && {
					'payment_intent_data[application_fee_amount]': String(order.share)
				}),
				success_url: `${order.returnTo}${BOUGHT_HASH}`,
				cancel_url: order.returnTo
			}
		});
		if (!session) throw new Error('stripe: no such seller');
		return { id: session.id, url: session.url };
	}

	async find(saleId: string, sellerId: string): Promise<FoundSale | undefined> {
		const session = await this.#stripe.ask<StripeSession>(
			'GET',
			`/checkout/sessions/${encodeURIComponent(saleId)}?expand[]=payment_intent.latest_charge`,
			{ account: sellerId }
		);
		if (!session) return undefined;
		const charge = session.payment_intent?.latest_charge;
		const paid = session.payment_status === 'paid';
		return {
			// A payment disputed at the bank was taken back by the buyer, whoever wins.
			state: !paid ? 'waiting' : charge?.refunded || charge?.disputed ? 'returned' : 'paid',
			paidAt: paid && charge ? charge.created * 1000 : undefined,
			paid: session.amount_total,
			currency: session.currency.toUpperCase(),
			paymentId: session.payment_intent?.id
		};
	}

	async refund(paymentId: string, sellerId: string): Promise<void> {
		await this.#stripe.ask('POST', '/refunds', {
			account: sellerId,
			fields: {
				payment_intent: paymentId,
				refund_application_fee: 'true',
				reason: 'requested_by_customer'
			},
			idempotencyKey: `refund-${paymentId}`
		});
	}

	async readNotice(headers: Headers, body: string, now: number): Promise<SaleNotice> {
		if (!(await this.#stripe.signed(headers, body, now))) return { genuine: false };
		const { type, account, data } = JSON.parse(body) as StripeEvent;
		if (type.startsWith('checkout.session.')) return { genuine: true, saleId: data.object.id };
		if (type.startsWith('charge.') && data.object.payment_intent) {
			return { genuine: true, paymentId: data.object.payment_intent };
		}
		return type === 'account.updated' ? { genuine: true, sellerId: account } : { genuine: true };
	}
}
