import { describe, expect, it } from 'vitest';
import { toHex } from '../../../src/lib/core/codes/hash.ts';
import type { SalesProvider } from '../../../src/lib/core/payments/sales-provider.ts';
import { salesOpen, salesProviders } from '../sales.ts';
import { PracticeSales } from './practice-sales.ts';
import { StripeSales } from './stripe-sales.ts';

const SECRET = 'whsec_sales';

/** Enough of Stripe Connect, in the shapes its reference gives, to sign up, sell and refund. */
function fakeStripe() {
	const calls: { method: string; path: string; fields: URLSearchParams; headers: Headers }[] = [];
	const charge = { created: 1_900_000_000, refunded: false, disputed: false };
	const seller = { id: 'acct_1', charges_enabled: true, payouts_enabled: true };
	const session = { id: 'cs_1', payment_status: 'paid', amount_total: 0 };
	const send = async (url: string, init: RequestInit): Promise<Response> => {
		const path = url.replace('https://api.stripe.com/v1', '');
		const fields = new URLSearchParams(init.body as string | undefined);
		const headers = new Headers(init.headers);
		calls.push({ method: init.method!, path, fields, headers });
		if (path === '/accounts' || path === '/accounts/acct_1') return Response.json(seller);
		if (path === '/account_links') return Response.json({ url: 'https://connect.stripe.com/s/1' });
		// Everything of a sale is in the seller's account, so nobody else finds it.
		const theirs = headers.get('Stripe-Account') === 'acct_1';
		if (theirs && path === '/checkout/sessions') {
			session.amount_total = Number(fields.get('line_items[0][price_data][unit_amount]'));
			return Response.json({ id: session.id, url: 'https://checkout.stripe.com/c/pay/cs_1' });
		}
		if (theirs && path.startsWith('/checkout/sessions/cs_1?')) {
			const payment_intent =
				session.payment_status === 'paid' ? { id: 'pi_1', latest_charge: charge } : null;
			return Response.json({ ...session, currency: 'usd', payment_intent });
		}
		if (theirs && path === '/refunds') {
			charge.refunded = true;
			return Response.json({ id: 're_1' });
		}
		return Response.json({ error: { code: 'resource_missing' } }, { status: 404 });
	};
	return { calls, charge, seller, session, send };
}

const stripe = (send?: ReturnType<typeof fakeStripe>['send'], key = 'sk_test_1') =>
	new StripeSales({
		key,
		noticeSecret: SECRET,
		send: send ?? (() => Promise.reject(new Error('no network')))
	});

async function signed(event: unknown, secret = SECRET): Promise<[Headers, string, number]> {
	const text = new TextEncoder();
	const body = JSON.stringify(event);
	const now = 1_800_000_000;
	const hmac = { name: 'HMAC', hash: 'SHA-256' };
	const key = await crypto.subtle.importKey('raw', text.encode(secret), hmac, false, ['sign']);
	const hex = toHex(await crypto.subtle.sign('HMAC', key, text.encode(`${now}.${body}`)));
	return [new Headers({ 'Stripe-Signature': `t=${now},v1=${hex}` }), body, now * 1000];
}

const ORDER = {
	name: 'Hidden Wolves',
	amount: 500,
	share: 50,
	returnTo: 'https://app.test/workshop/abc'
};

// What the port promises, of every adapter. A new provider is added to this list.
const adapters: [string, () => SalesProvider][] = [
	['Stripe', () => stripe(fakeStripe().send)],
	['practice', () => new PracticeSales()]
];

describe.each(adapters)('the sales port: %s', (_name, make) => {
	it('sells for a creator, says what was paid, and sends it all back once', async () => {
		const provider = make();
		const sellerId = await provider.addSeller('brave-otter');
		expect(await provider.seller(sellerId)).toBe('ready');
		expect(await provider.sellerPage(sellerId, ORDER.returnTo)).toMatch(/^https:/);
		const { id, url } = await provider.checkout({ ...ORDER, sellerId });
		expect(url).toMatch(/^https:/);
		const found = (await provider.find(id, sellerId))!;
		expect(found).toMatchObject({ state: 'paid', paid: 500, currency: 'USD' });
		expect(found.paidAt).toBeGreaterThan(0);
		await provider.refund(found.paymentId!, sellerId);
		await provider.refund(found.paymentId!, sellerId);
		expect(await provider.find(id, sellerId)).toMatchObject({ state: 'returned' });
	});

	it("finds nothing of another seller's, and refuses a message nobody signed", async () => {
		const provider = make();
		const sellerId = await provider.addSeller('brave-otter');
		const { id } = await provider.checkout({ ...ORDER, sellerId });
		expect(await provider.find(id, 'someone-else')).toBeUndefined();
		expect(await provider.readNotice(new Headers(), '{}', Date.now())).toEqual({ genuine: false });
	});
});

describe('Stripe Connect', () => {
	it('opens an account the creator runs, whose fees and losses are never ours', async () => {
		const { calls, send } = fakeStripe();
		await stripe(send).addSeller('brave-otter');
		expect(Object.fromEntries(calls[0].fields)).toEqual({
			'controller[fees][payer]': 'account',
			'controller[losses][payments]': 'stripe',
			'controller[requirement_collection]': 'stripe',
			'controller[stripe_dashboard][type]': 'full'
		});
		expect(calls[0].headers.get('Idempotency-Key')).toBe('seller-brave-otter');
	});

	it('sends a creator to sign up until Stripe takes and pays out for them', async () => {
		const { seller, send } = fakeStripe();
		seller.payouts_enabled = false;
		const provider = stripe(send);
		expect(await provider.seller('acct_1')).toBe('checking');
		expect(await provider.sellerPage('acct_1', ORDER.returnTo)).toContain('connect.stripe.com');
		seller.payouts_enabled = true;
		expect(await provider.sellerPage('acct_1', ORDER.returnTo)).toContain('dashboard.stripe.com');
		expect(await provider.seller('acct_gone')).toBe('checking');
	});

	it("charges in the creator's account, with our share as its fee, and gives both back", async () => {
		const { calls, send } = fakeStripe();
		const provider = stripe(send);
		await provider.checkout({ ...ORDER, sellerId: 'acct_1' });
		const [sale] = calls;
		expect(sale.headers.get('Stripe-Account')).toBe('acct_1');
		expect(sale.fields.get('payment_intent_data[application_fee_amount]')).toBe('50');
		expect(sale.fields.get('success_url')).toBe(`${ORDER.returnTo}#bought`);
		await provider.checkout({ ...ORDER, share: 0, sellerId: 'acct_1' });
		expect(calls[1].fields.has('payment_intent_data[application_fee_amount]')).toBe(false);
		await provider.refund('pi_1', 'acct_1');
		expect(calls[2].headers.get('Stripe-Account')).toBe('acct_1');
		expect(calls[2].fields.get('refund_application_fee')).toBe('true');
	});

	it('counts a sale only once paid, and not after a dispute', async () => {
		const { charge, session, send } = fakeStripe();
		const provider = stripe(send);
		session.payment_status = 'unpaid';
		expect(await provider.find('cs_1', 'acct_1')).toMatchObject({
			state: 'waiting',
			paidAt: undefined
		});
		session.payment_status = 'paid';
		charge.disputed = true;
		expect(await provider.find('cs_1', 'acct_1')).toMatchObject({ state: 'returned' });
	});

	it('says what each signed message is about', async () => {
		const about = async (event: Record<string, unknown>, secret?: string) =>
			stripe().readNotice(...(await signed({ account: 'acct_1', ...event }, secret)));
		const paid = { type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } };
		expect(await about(paid)).toEqual({ genuine: true, saleId: 'cs_1' });
		expect(await about(paid, 'whsec_other')).toEqual({ genuine: false });
		for (const [type, id] of [
			['charge.refunded', 'ch_1'],
			['charge.dispute.created', 'dp_1']
		]) {
			const data = { object: { id, payment_intent: 'pi_1' } };
			expect(await about({ type, data })).toEqual({ genuine: true, paymentId: 'pi_1' });
		}
		const updated = { type: 'account.updated', data: { object: { id: 'acct_1' } } };
		expect(await about(updated)).toEqual({ genuine: true, sellerId: 'acct_1' });
		const other = { type: 'payout.paid', data: { object: { id: 'po_1' } } };
		expect(await about(other)).toEqual({ genuine: true });
	});
});

describe('the settings', () => {
	const live = new URL('https://app.test');
	const KEYS = { STRIPE_KEY: 'sk_test_1', STRIPE_SALES_NOTICE_SECRET: SECRET };

	it('sell nothing until they say who through', () => {
		expect(salesProviders({}, live)).toEqual([]);
		const providers = salesProviders(KEYS, live);
		expect(providers.map(({ id }) => id)).toEqual(['stripe-test']);
		expect(salesOpen(KEYS, providers)).toBeUndefined();
		expect(salesOpen({ ...KEYS, WORKSHOP_SALES: 'stripe-test' }, providers)).toBe(providers[0]);
		// Live sales never open with a sandbox's keys.
		expect(salesOpen({ ...KEYS, WORKSHOP_SALES: 'stripe' }, providers)).toBeUndefined();
	});

	it('give pretend money to a local server alone', () => {
		const settings = { WORKSHOP_SALES: 'practice-test' };
		expect(salesProviders(settings, live)).toEqual([]);
		expect(salesProviders(settings, new URL('http://localhost'))).toHaveLength(1);
	});
});
