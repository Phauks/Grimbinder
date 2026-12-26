import { describe, expect, it, vi } from 'vitest';
import { isTestProvider } from '../../../src/lib/core/payments/payment-provider.ts';
import type { PaymentProvider } from '../../../src/lib/core/payments/payment-provider.ts';
import { toHex } from '../../../src/lib/core/codes/hash.ts';
import { onSale, paymentProviders } from '../providers.ts';
import { PracticePayments } from './practice.ts';
import { StripePayments } from './stripe.ts';

const SECRET = 'whsec_test';
const END = 1_900_000_000;
const PAID = END - 300 * 86_400;
/** Cents and how often; the covering ones are the plain ones worked out with `FEES`. */
const PRICES: Record<string, [number, 'month' | 'year']> = {
	price_m: [500, 'month'],
	price_m_covers: [570, 'month'],
	price_y: [5000, 'year'],
	price_y_covers: [5414, 'year'],
	price_wrong: [599, 'month']
};
const FEES = { rate: 0.071, fixed: 30 };
const GIFT_FEES = { rate: 0.064, fixed: 30 };

/** Enough of Stripe's API, in the shapes its reference gives, to buy, read, cancel and refund. */
function fakeStripe() {
	const calls: { method: string; path: string; fields: URLSearchParams; headers: Headers }[] = [];
	const sold = new Map<string, Record<string, unknown>>();
	const charge = { amount_refunded: 0, disputed: false };
	const refunds = new Set<string>();
	/** Payments that stand alone, by id: a gift's. */
	const intents = new Map<string, Record<string, unknown>>();
	const send = async (url: string, init: RequestInit): Promise<Response> => {
		const path = url.replace('https://api.stripe.com/v1', '');
		const fields = new URLSearchParams(init.body as string | undefined);
		calls.push({ method: init.method!, path, fields, headers: new Headers(init.headers) });
		if (path === '/checkout/sessions' && fields.get('mode') === 'payment') {
			const id = `pi_gift_${intents.size + 1}`;
			const metadata = Object.fromEntries(
				[...fields].flatMap(([name, value]) => {
					const key = /^payment_intent_data\[metadata\]\[(\w+)\]$/.exec(name)?.[1];
					return key ? [[key, value]] : [];
				})
			);
			intents.set(id, {
				id,
				status: 'succeeded',
				amount_received: Number(fields.get('line_items[0][price_data][unit_amount]')),
				currency: fields.get('line_items[0][price_data][currency]'),
				created: PAID,
				metadata,
				latest_charge: { ...charge, created: PAID + 60 }
			});
			return Response.json({ url: `https://checkout.stripe.com/c/pay/${id}` });
		}
		const intent = intents.get(path.replace(/^\/payment_intents\/|\?.*$/g, ''));
		if (intent) return Response.json(intent);
		if (path === '/checkout/sessions') {
			const id = `sub_${sold.size + 1}`;
			sold.set(id, {
				id,
				status: 'active',
				customer: 'cus_1',
				trial_end: fields.get('subscription_data[trial_period_days]') ? END : null,
				default_payment_method: { card: { fingerprint: 'print_1' } },
				cancel_at: null,
				cancel_at_period_end: false,
				metadata: {
					account: fields.get('subscription_data[metadata][account]'),
					plan: fields.get('subscription_data[metadata][plan]')
				},
				items: {
					data: [
						{
							id: 'si_1',
							current_period_end: END,
							price: { id: fields.get('line_items[0][price]') }
						}
					]
				}
			});
			return Response.json({ url: `https://checkout.stripe.com/c/pay/${id}` });
		}
		if (path === '/billing_portal/sessions')
			return Response.json({ url: 'https://billing.stripe.com/p/session' });
		if (path.startsWith('/invoices?')) {
			const query = new URLSearchParams(path.split('?')[1]);
			const subscription = sold.get(query.get('subscription')!) as
				{ items: { data: { price: { id: string } }[] } } | undefined;
			if (!subscription) return Response.json({ data: [] });
			const [amount_paid] = PRICES[subscription.items.data[0].price.id];
			const lines = { data: [{ period: { start: END - 365 * 86_400, end: END } }] };
			const invoice = { currency: 'usd', status_transitions: { paid_at: PAID }, lines };
			const payment = { type: 'payment_intent', payment_intent: 'pi_1' };
			const payments = {
				data: [
					{ status: 'canceled', payment: { ...payment, payment_intent: 'pi_0' } },
					{ status: 'paid', payment }
				]
			};
			// The newest took no money, as one a coupon covers doesn't.
			return Response.json({
				data: [
					{ ...invoice, amount_paid: 0, payments: { data: [] } },
					{ ...invoice, amount_paid, payments }
				]
			});
		}
		if (path.startsWith('/invoice_payments?')) {
			const query = new URLSearchParams(path.split('?')[1]);
			if (query.get('payment[payment_intent]') !== 'pi_1') return Response.json({ data: [] });
			const parent = { subscription_details: { subscription: 'sub_1' } };
			return Response.json({ data: [{ invoice: { parent } }] });
		}
		if (path === '/payment_intents/pi_1?expand[]=latest_charge')
			return Response.json({ latest_charge: charge });
		if (path === '/refunds') {
			const key = calls.at(-1)!.headers.get('Idempotency-Key')!;
			const gift = intents.get(fields.get('payment_intent')!)?.latest_charge as typeof charge;
			if (!refunds.has(key)) (gift ?? charge).amount_refunded += Number(fields.get('amount'));
			refunds.add(key);
			return Response.json({ id: 're_1', status: 'succeeded' });
		}
		if (path.startsWith('/prices/')) {
			const price = PRICES[path.replace('/prices/', '')];
			if (!price) return Response.json({}, { status: 404 });
			const [unit_amount, interval] = price;
			return Response.json({
				unit_amount,
				currency: 'usd',
				product: 'prod_pro',
				tax_behavior: 'exclusive',
				recurring: { interval, interval_count: 1 }
			});
		}
		const subscription = sold.get(path.replace(/^\/subscriptions\/|\?.*$/g, ''));
		if (!subscription || (init.method === 'DELETE' && subscription.status === 'canceled'))
			return Response.json({ error: { code: 'resource_missing' } }, { status: 404 });
		if (init.method === 'DELETE') subscription.status = 'canceled';
		const price = fields.get('items[0][price]');
		if (price && fields.get('items[0][id]') === 'si_1') {
			subscription.items = {
				data: [{ id: 'si_1', current_period_end: END, price: { id: price } }]
			};
		}
		if (fields.get('cancel_at_period_end') === 'true') subscription.cancel_at_period_end = true;
		return Response.json(subscription);
	};
	return { calls, sold, charge, intents, send };
}

function stripe(send?: ReturnType<typeof fakeStripe>['send'], managed = false, key = 'sk_test_1') {
	return new StripePayments({
		key,
		noticeSecret: SECRET,
		prices: new Map([
			['monthly', { plain: 'price_m', covering: 'price_m_covers' }],
			['yearly', { plain: 'price_y', covering: 'price_y_covers' }]
		]),
		fees: FEES,
		giftFees: GIFT_FEES,
		managed,
		send: send ?? (() => Promise.reject(new Error('no network')))
	});
}

async function signature(body: string, at: number, secret = SECRET): Promise<string> {
	const text = new TextEncoder();
	const key = await crypto.subtle.importKey(
		'raw',
		text.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	return toHex(await crypto.subtle.sign('HMAC', key, text.encode(`${at}.${body}`)));
}

// What the port promises, of every adapter. A new provider is added to this list.
const adapters: [string, () => { provider: PaymentProvider; idFrom: (page: string) => string }][] =
	[
		[
			'Stripe',
			() => ({ provider: stripe(fakeStripe().send), idFrom: (page) => page.split('/').at(-1)! })
		],
		[
			'practice',
			() => ({ provider: new PracticePayments(), idFrom: (page) => page.split('#paid/')[1] })
		]
	];

describe.each(adapters)('the payment port: %s', (_name, make) => {
	const order = {
		accountId: 'brave-otter',
		plan: 'yearly',
		coversFees: false,
		returnTo: 'https://app.test/account'
	};

	it('sells a plan, and says whose the subscription is', async () => {
		const { provider, idFrom } = make();
		expect(provider.plans).toContain('yearly');
		const id = idFrom(await provider.checkout(order));
		expect(await provider.find(id)).toMatchObject({
			id,
			accountId: 'brave-otter',
			plan: 'yearly',
			state: 'active',
			cancels: false,
			coversFees: false
		});
		expect((await provider.find(id))!.paidUntil).toBeGreaterThan(Date.now());
	});

	it('gives each plan its price, and the sum behind covering the fees', async () => {
		const { provider } = make();
		const offers = await provider.offers();
		expect(offers.map(({ plan }) => plan)).toEqual(provider.plans);
		expect(offers[0]).toEqual({
			plan: 'monthly',
			amount: 500,
			currency: 'USD',
			every: 'month',
			covering: { ...FEES, fee: 70, total: 570 }
		});
	});

	it('covers the fees when asked to, and can stop and start again', async () => {
		const { provider, idFrom } = make();
		const id = idFrom(await provider.checkout({ ...order, coversFees: true }));
		expect(await provider.find(id)).toMatchObject({ plan: 'yearly', coversFees: true });
		for (const covers of [false, false, true]) {
			await provider.coverFees(id, covers);
			expect(await provider.find(id)).toMatchObject({ plan: 'yearly', coversFees: covers });
		}
		await provider.coverFees('nobody', true);
	});

	it('stops renewing but keeps the time paid for, or ends at once, and twice is fine', async () => {
		const { provider, idFrom } = make();
		const id = idFrom(await provider.checkout(order));
		await provider.cancel(id, 'period-end');
		await provider.cancel(id, 'period-end');
		expect(await provider.find(id)).toMatchObject({ state: 'active', cancels: true });
		await provider.cancel(id, 'now');
		await provider.cancel(id, 'now');
		expect(await provider.find(id)).toMatchObject({ state: 'ended' });
	});

	it('gives a payment back in parts, and once however often it is asked', async () => {
		const { provider, idFrom } = make();
		const id = idFrom(await provider.checkout({ ...order, coversFees: true }));
		const payment = (await provider.lastPayment(id))!;
		expect(payment).toMatchObject({ paid: 5414, currency: 'USD', refunded: 0 });
		expect(payment.until).toBeGreaterThan(payment.from);
		await provider.refund(payment, 1000);
		await provider.refund(payment, 1000);
		const after = (await provider.lastPayment(id))!;
		expect(after.refunded).toBe(1000);
		await provider.refund(after, 4414);
		expect((await provider.lastPayment(id))!.refunded).toBe(5414);
		expect(await provider.find(id)).toMatchObject({ state: 'active' });
		expect(await provider.lastPayment('nobody')).toBeUndefined();
	});

	it('sells a gift paid once, says who it is from and for, and gives it back', async () => {
		const { provider } = make();
		expect((await provider.giftOffers())[0]).toEqual({
			plan: 'monthly',
			amount: 500,
			currency: 'USD',
			every: 'month',
			covering: { ...GIFT_FEES, fee: 66, total: 566 }
		});
		const page = await provider.checkoutGift({
			giverId: 'brave-otter',
			order: 'order-1',
			plan: 'yearly',
			coversFees: true,
			paidTo: 'https://app.test/account#gave',
			returnTo: 'https://app.test/plans'
		});
		const id = page.split('/').at(-1)!;
		const gift = (await provider.findGift(id))!;
		expect(gift).toMatchObject({
			id,
			giverId: 'brave-otter',
			order: 'order-1',
			months: 12,
			paid: 5374,
			currency: 'USD',
			refunded: 0
		});
		await provider.refund(gift, gift.paid);
		await provider.refund(gift, gift.paid);
		expect((await provider.findGift(id))!.refunded).toBe(5374);
		expect(await provider.find(id)).toBeUndefined();
		expect(await provider.findGift('nobody')).toBeUndefined();
	});

	it('knows nothing of an id it never sold, and refuses an unsigned notice', async () => {
		const { provider } = make();
		expect(await provider.find('nobody')).toBeUndefined();
		await provider.cancel('nobody', 'now');
		expect(await provider.readNotice(new Headers(), '{}', Date.now())).toEqual({ genuine: false });
	});
});

describe('Stripe', () => {
	it('sends the plan and the account id, and nothing else about the person', async () => {
		const { calls, send } = fakeStripe();
		const returnTo = 'https://app.test/account';
		await stripe(send).checkout({
			accountId: 'brave-otter',
			plan: 'monthly',
			coversFees: false,
			returnTo
		});
		expect(Object.fromEntries(calls[0].fields)).toEqual({
			mode: 'subscription',
			'line_items[0][price]': 'price_m',
			'line_items[0][quantity]': '1',
			'subscription_data[metadata][account]': 'brave-otter',
			'subscription_data[metadata][plan]': 'monthly',
			success_url: `${returnTo}#paid`,
			cancel_url: returnTo
		});
		expect(calls[0].headers.get('Authorization')).toBe('Bearer sk_test_1');
		expect(calls[0].headers.get('Stripe-Version')).toBe('2026-12-16.endive');
	});

	it('charges the covering price, and changes it without a charge now', async () => {
		const { calls, send } = fakeStripe();
		const provider = stripe(send);
		await provider.checkout({ accountId: 'a', plan: 'monthly', coversFees: true, returnTo: 'x' });
		expect(calls[0].fields.get('line_items[0][price]')).toBe('price_m_covers');
		await provider.coverFees('sub_1', false);
		expect(Object.fromEntries(calls.at(-1)!.fields)).toEqual({
			'items[0][id]': 'si_1',
			'items[0][price]': 'price_m',
			proration_behavior: 'none'
		});
	});

	it('reads the last payment that took money, and refunds it by its own id', async () => {
		const { calls, charge, send } = fakeStripe();
		const provider = stripe(send);
		await provider.checkout({ accountId: 'a', plan: 'yearly', coversFees: false, returnTo: 'x' });
		const payment = (await provider.lastPayment('sub_1'))!;
		expect(payment).toEqual({
			id: 'pi_1',
			paidAt: PAID * 1000,
			paid: 5000,
			currency: 'USD',
			refunded: 0,
			from: (END - 365 * 86_400) * 1000,
			until: END * 1000
		});
		await provider.refund(payment, 3333);
		expect(Object.fromEntries(calls.at(-1)!.fields)).toEqual({
			payment_intent: 'pi_1',
			amount: '3333',
			reason: 'requested_by_customer'
		});
		// The bank decides a dispute, so nothing more is ours to give back.
		charge.disputed = true;
		expect((await provider.lastPayment('sub_1'))!.refunded).toBe(5000);
		expect(await provider.subscriptionOf('pi_1')).toBe('sub_1');
		expect(await provider.subscriptionOf('pi_gift_1')).toBeUndefined();
	});

	it('never offers a covering price that is not the sum people would see', async () => {
		const wrong = vi.spyOn(console, 'error').mockImplementation(() => {});
		const settings = { key: 'sk_test_1', noticeSecret: SECRET, managed: false };
		const { send } = fakeStripe();
		const offered = async (covering: string | undefined, fees?: typeof FEES) => {
			const prices = new Map([['monthly', { plain: 'price_m', covering }]]);
			const [offer] = await new StripePayments({ ...settings, prices, fees, send }).offers();
			return offer.covering !== undefined;
		};
		expect(await offered('price_m_covers', FEES)).toBe(true);
		expect(wrong).not.toHaveBeenCalled();
		expect(await offered('price_wrong', FEES)).toBe(false);
		expect(wrong).toHaveBeenCalledWith(expect.stringContaining('570'));
		expect(await offered('price_m_covers')).toBe(false);
		expect(await offered(undefined, FEES)).toBe(false);
		wrong.mockRestore();
	});

	it('sells through Managed Payments only when asked to', async () => {
		const { calls, send } = fakeStripe();
		await stripe(send, true).checkout({
			accountId: 'a',
			plan: 'monthly',
			coversFees: false,
			returnTo: 'x'
		});
		expect(calls[0].fields.get('managed_payments[enabled]')).toBe('true');
	});

	it.each([
		['incomplete', 'waiting'],
		['trialing', 'active'],
		['past_due', 'late'],
		['unpaid', 'waiting'],
		['canceled', 'ended'],
		['something new', 'waiting']
	])('reads the status %s as %s', async (status, state) => {
		const { sold, send } = fakeStripe();
		const provider = stripe(send);
		await provider.checkout({ accountId: 'a', plan: 'monthly', coversFees: false, returnTo: 'x' });
		sold.get('sub_1')!.status = status;
		expect(await provider.find('sub_1')).toMatchObject({ state, paidUntil: END * 1000 });
	});

	it('asks for free days first, and says a trial is one until something is paid', async () => {
		const { send, sold, calls } = fakeStripe();
		const provider = stripe(send);
		await provider.checkout({
			accountId: 'a',
			plan: 'monthly',
			coversFees: false,
			freeDays: 7,
			returnTo: 'https://x/account'
		});
		expect(calls[0].fields.get('subscription_data[trial_period_days]')).toBe('7');
		// Stripe asks for a card anyway, unless told to skip it.
		expect(calls[0].fields.has('payment_method_collection')).toBe(false);
		const subscription = sold.get('sub_1')!;
		subscription.status = 'trialing';
		expect(await provider.find('sub_1')).toMatchObject({ state: 'active', trial: true });
		expect(await provider.cardOf('sub_1')).toBe('print_1');
		// The first payment failed: the month it is for has begun at Stripe, but nobody paid for it.
		subscription.status = 'past_due';
		subscription.items = {
			data: [
				{
					id: 'si_1',
					current_period_start: END,
					current_period_end: END + 30 * 86_400,
					price: { id: 'price_m' }
				}
			]
		};
		expect(await provider.find('sub_1')).toMatchObject({
			state: 'late',
			trial: true,
			paidUntil: END * 1000
		});
		subscription.status = 'active';
		expect(await provider.find('sub_1')).toMatchObject({ state: 'active', trial: false });
	});

	it('names the plan by its price, so a switch on Stripe’s own page counts', async () => {
		const { sold, send } = fakeStripe();
		const provider = stripe(send);
		await provider.checkout({ accountId: 'a', plan: 'monthly', coversFees: false, returnTo: 'x' });
		sold.get('sub_1')!.items = {
			data: [{ current_period_end: END, price: { id: 'price_y' } }]
		};
		expect((await provider.find('sub_1'))!.plan).toBe('yearly');
		// A price no longer on sale: the plan it was bought as.
		sold.get('sub_1')!.items = { data: [{ current_period_end: END, price: { id: 'old' } }] };
		expect((await provider.find('sub_1'))!.plan).toBe('monthly');
	});

	it('takes a signed notice about a subscription, and passes over other events', async () => {
		const now = Date.now();
		const at = Math.floor(now / 1000);
		const read = async (body: string, header: string) =>
			stripe().readNotice(new Headers({ 'Stripe-Signature': header }), body, now);
		const body = JSON.stringify({
			type: 'customer.subscription.updated',
			data: { object: { id: 'sub_1' } }
		});
		const good = await signature(body, at);
		const wrong = await signature(body, at, 'whsec_old');
		const genuine = { genuine: true, subscriptionId: 'sub_1' };
		expect(await read(body, `t=${at},v1=${good}`)).toEqual(genuine);
		// Two signatures while the secret is being replaced, and entries it doesn't know.
		expect(await read(body, `t=${at},v1=${wrong},v1=${good},v0=x,payload=y`)).toEqual(genuine);

		expect(await read(body, `t=${at},v1=${wrong}`)).toEqual({ genuine: false });
		expect(await read(body, `t=${at},v0=${good}`)).toEqual({ genuine: false });
		expect(await read(`${body} `, `t=${at},v1=${good}`)).toEqual({ genuine: false });
		const old = at - 6 * 60;
		expect(await read(body, `t=${old},v1=${await signature(body, old)}`)).toEqual({
			genuine: false
		});

		const other = JSON.stringify({ type: 'invoice.paid', data: { object: { id: 'in_1' } } });
		expect(await read(other, `t=${at},v1=${await signature(other, at)}`)).toEqual({
			genuine: true
		});
	});

	it('sells a gift of the plan’s own product as one payment', async () => {
		const { calls, send } = fakeStripe();
		await stripe(send, true).checkoutGift({
			giverId: 'a',
			order: 'b',
			plan: 'monthly',
			coversFees: false,
			paidTo: 'https://app.test/account#gave',
			returnTo: 'https://app.test/plans'
		});
		expect(Object.fromEntries(calls.at(-1)!.fields)).toEqual({
			mode: 'payment',
			'line_items[0][price_data][product]': 'prod_pro',
			'line_items[0][price_data][currency]': 'usd',
			'line_items[0][price_data][unit_amount]': '500',
			'line_items[0][price_data][tax_behavior]': 'exclusive',
			'line_items[0][quantity]': '1',
			'payment_intent_data[metadata][gift_from]': 'a',
			'payment_intent_data[metadata][gift_order]': 'b',
			'payment_intent_data[metadata][gift_months]': '1',
			success_url: 'https://app.test/account#gave',
			cancel_url: 'https://app.test/plans',
			'managed_payments[enabled]': 'true'
		});
	});

	it('takes an amount of one’s own once, for so many months', async () => {
		const { calls, send } = fakeStripe();
		await stripe(send, true).checkoutGift({
			giverId: 'a',
			order: 'b',
			plan: 'monthly',
			coversFees: false,
			own: { amount: 8000, months: 12 },
			paidTo: 'https://app.test/account#thanks',
			returnTo: 'https://app.test/sponsor'
		});
		expect(Object.fromEntries(calls.at(-1)!.fields)).toMatchObject({
			mode: 'payment',
			'line_items[0][price_data][unit_amount]': '8000',
			'payment_intent_data[metadata][gift_months]': '12'
		});
	});

	it('knows a gift by its payment, and counts one in dispute as paid back', async () => {
		const now = Date.now();
		const read = async (type: string, object: object) => {
			const body = JSON.stringify({ type, data: { object } });
			const at = Math.floor(now / 1000);
			const header = `t=${at},v1=${await signature(body, at)}`;
			return stripe().readNotice(new Headers({ 'Stripe-Signature': header }), body, now);
		};
		const gift = { genuine: true, giftId: 'pi_9' };
		const paid = { id: 'pi_9', metadata: { gift_order: 'b' } };
		expect(await read('payment_intent.succeeded', paid)).toEqual(gift);
		// A subscription's payment says so too, and is not a gift.
		expect(await read('payment_intent.succeeded', { id: 'pi_9', metadata: {} })).toEqual({
			genuine: true
		});
		const of = { id: 'ch_1', payment_intent: 'pi_9' };
		const back = { ...gift, moneyBackId: 'pi_9' };
		expect(await read('charge.refunded', of)).toEqual(back);
		expect(await read('charge.dispute.created', { ...of, id: 'dp_1' })).toEqual(back);

		const { intents, send } = fakeStripe();
		const intent = {
			id: 'pi_9',
			status: 'succeeded',
			amount_received: 500,
			currency: 'usd',
			created: PAID,
			metadata: { gift_from: 'a', gift_order: 'b', gift_months: '1' },
			latest_charge: { amount_refunded: 0, disputed: true, created: PAID }
		};
		intents.set('pi_9', intent);
		expect(await stripe(send).findGift('pi_9')).toMatchObject({ paid: 500, refunded: 500 });
		intents.set('pi_9', { ...intent, status: 'processing' });
		expect(await stripe(send).findGift('pi_9')).toBeUndefined();
		intents.set('pi_9', { ...intent, metadata: {} });
		expect(await stripe(send).findGift('pi_9')).toBeUndefined();
	});

	it('throws when Stripe refuses, without repeating what the person typed', async () => {
		const provider = stripe(async () =>
			Response.json(
				{ error: { type: 'card_error', code: 'nope', message: 'jo@example.com' } },
				{ status: 402 }
			)
		);
		await expect(provider.find('sub_1')).rejects.toThrow(
			'stripe: GET subscriptions 402 card_error nope'
		);
	});
});

describe('which providers run', () => {
	const live = new URL('https://app.test/');
	const local = new URL('http://localhost:8787/');
	const keys = { STRIPE_NOTICE_SECRET: SECRET, STRIPE_PRICES: 'monthly=price_m, yearly=price_y' };

	it('runs none until one is set up, and never the practice one on a real site', () => {
		expect(paymentProviders({}, live)).toEqual([]);
		expect(paymentProviders({ STRIPE_KEY: 'sk_live_1' }, live)).toEqual([]);
		expect(paymentProviders({ PAYMENT_PROVIDER: 'practice-test' }, live)).toEqual([]);
		expect(paymentProviders({ PAYMENT_PROVIDER: 'practice-test' }, local)).toHaveLength(1);
	});

	it('keeps serving a provider that is no longer on sale', () => {
		const env = { ...keys, STRIPE_KEY: 'rk_live_1' };
		const [provider] = paymentProviders(env, live);
		expect(provider.plans).toEqual(['monthly', 'yearly']);
		expect(onSale(env, [provider])).toBeUndefined();
		expect(onSale({ ...env, PAYMENT_PROVIDER: 'stripe' }, [provider])).toBe(provider);
	});

	it('reads the second price of a plan as the one that covers the fees', async () => {
		const STRIPE_PRICES = 'monthly=price_m/price_m_covers, yearly=price_y';
		const env = { ...keys, STRIPE_KEY: 'sk_test_1', STRIPE_PRICES, STRIPE_FEES: '7.1%+30' };
		vi.stubGlobal('fetch', fakeStripe().send);
		const [monthly, yearly] = await paymentProviders(env, live)[0].offers();
		vi.unstubAllGlobals();
		expect(monthly.covering?.total).toBe(570);
		expect(yearly).toMatchObject({ amount: 5000 });
		expect(yearly.covering).toBeUndefined();
	});

	it('sells a plan for 4 people, but never as a gift', async () => {
		const STRIPE_PRICES = 'monthly=price_m,yearly=price_y,monthly-4=price_y';
		const env = { ...keys, STRIPE_KEY: 'sk_test_1', STRIPE_PRICES };
		vi.stubGlobal('fetch', fakeStripe().send);
		const [provider] = paymentProviders(env, live);
		const names = (offers: { plan: string }[]) => offers.map(({ plan }) => plan);
		const [sold, given] = [await provider.offers(), await provider.giftOffers()];
		vi.unstubAllGlobals();
		expect(names(sold)).toEqual(['monthly', 'yearly', 'monthly-4']);
		expect(names(given)).toEqual(['monthly', 'yearly']);
	});

	it('tells a sandbox’s keys from real ones', () => {
		expect(isTestProvider(stripe(undefined, false, 'sk_live_1').id)).toBe(false);
		expect(isTestProvider(stripe(undefined, false, 'sk_test_1').id)).toBe(true);
		const env = { ...keys, STRIPE_KEY: 'sk_test_1', PAYMENT_PROVIDER: 'stripe' };
		expect(onSale(env, paymentProviders(env, live))).toBeUndefined();
	});
});
