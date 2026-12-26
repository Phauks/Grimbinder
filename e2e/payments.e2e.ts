import { expect, test, type APIRequestContext } from '@playwright/test';
import { PRIVACY_VERSION } from '../src/lib/core/protocol/account/account-protocol.ts';
import {
	CANCEL_API,
	CHECKOUT_API,
	COVER_FEES_API,
	MANAGE_API,
	NOTICES_API,
	PAYMENTS_API,
	REFUND_API,
	type PaymentsPage,
	type PaymentsRefund,
	type PaymentsStatus
} from '../src/lib/core/payments/payments-api.ts';
import { NEW_PASSWORD } from './sign-in.ts';

// Paid subscriptions (worker/payments/), bought from the practice provider, which only a local
// server runs (`PAYMENT_PROVIDER` in playwright.config.ts). Checked through the API: there is
// no screen for them yet.

const NOTICES = `${NOTICES_API}practice-test`;

async function newAccount(request: APIRequestContext, headers: Record<string, string>) {
	const email = `pays-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
	const start = await request.post('/api/auth/start', { headers, data: { email } });
	const { preview } = (await start.json()) as { preview: { code: string } };
	const verify = await request.post('/api/auth/verify', {
		headers,
		data: {
			email,
			code: preview.code,
			password: NEW_PASSWORD,
			acceptPrivacy: PRIVACY_VERSION
		}
	});
	expect(verify.ok()).toBe(true);
}

test('an account buys, keeps and cancels a subscription @data-check', async ({
	playwright,
	baseURL
}) => {
	const part = () => Math.floor(Math.random() * 254) + 1;
	const extraHTTPHeaders = { 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` };
	const json = { Origin: baseURL!, 'Content-Type': 'application/json' };
	const session = await playwright.request.newContext({ baseURL, extraHTTPHeaders });
	const provider = await playwright.request.newContext({
		baseURL,
		extraHTTPHeaders: { ...extraHTTPHeaders, 'Practice-Signature': 'practice' }
	});
	const status = async () => (await (await session.get(PAYMENTS_API)).json()) as PaymentsStatus;

	expect((await session.get(PAYMENTS_API)).status()).toBe(401);
	await newAccount(session, json);
	expect(await status()).toMatchObject({
		subscribed: false,
		plans: [
			{ plan: 'monthly', amount: 500, covering: { fee: 70, total: 570 } },
			{ plan: 'yearly', amount: 5000, covering: { fee: 414, total: 5414 } },
			{ plan: 'monthly-4', amount: 1400, covering: { fee: 139, total: 1539 } },
			{ plan: 'yearly-4', amount: 14_000, covering: { fee: 1102, total: 15_102 } },
			{ plan: 'support-10', amount: 1000 },
			{ plan: 'support-25', amount: 2500 },
			{ plan: 'support-50', amount: 5000 }
		],
		subscription: null
	});

	// Only people who said they are 18 or over can buy, from our own pages, what is on sale.
	const buy = (plan: string, headers = json) =>
		session.post(CHECKOUT_API, { headers, data: { plan } });
	expect((await buy('monthly')).status()).toBe(403);
	await session.put('/api/account/adult', { headers: json, data: { adult: true } });
	expect((await buy('monthly', { ...json, Origin: 'https://example.com' })).status()).toBe(403);
	expect((await buy('golden')).status()).toBe(400);
	const bought = await buy('monthly');
	const { url } = (await bought.json()) as PaymentsPage;
	expect(url).toContain(`${baseURL}/account#paid/`);
	const id = url.split('#paid/')[1];

	// Paying counts once the provider says so, and only the provider can.
	expect((await status()).subscribed).toBe(false);
	expect((await session.post(NOTICES, { headers: json, data: { id } })).status()).toBe(400);
	expect((await provider.post(NOTICES, { data: { id } })).status()).toBe(204);
	const paid = await status();
	expect(paid).toMatchObject({
		subscribed: true,
		subscription: { plan: 'monthly', state: 'active', cancels: false, coversFees: false }
	});
	expect((await buy('yearly')).status()).toBe(409);
	expect((await session.post(MANAGE_API, { headers: json })).status()).toBe(404);

	// Covering the fees is theirs to start and stop, and nobody else's.
	const cover = (coversFees: unknown, headers = json) =>
		session.post(COVER_FEES_API, { headers, data: { coversFees } });
	expect((await cover(true, { ...json, Origin: 'https://example.com' })).status()).toBe(403);
	expect((await cover('yes')).status()).toBe(400);
	for (const coversFees of [true, false]) {
		expect(await (await cover(coversFees)).json()).toMatchObject({ subscription: { coversFees } });
	}

	// A failed renewal keeps the paid tier while the card is tried again.
	await provider.post(NOTICES, { data: { id, state: 'late' } });
	expect(await status()).toMatchObject({ subscribed: true, subscription: { state: 'late' } });

	// Cancelling keeps the time paid for.
	const cancelled = await session.post(CANCEL_API, { headers: json });
	expect(await cancelled.json()).toMatchObject({
		subscribed: true,
		subscription: { cancels: true, paidUntil: paid.subscription!.paidUntil }
	});

	// Download my data has it, and deleting the account ends it at the provider.
	const file = (await (await session.get('/api/account/export')).json()) as {
		subscriptions: { id: string }[];
	};
	expect(file.subscriptions.map((each) => each.id)).toEqual([id]);
	expect((await session.delete('/api/account', { headers: json })).ok()).toBe(true);
	// Heard of again, it finds no account to go back to.
	expect((await provider.post(NOTICES, { data: { id, state: 'active' } })).status()).toBe(204);
	expect((await session.get(PAYMENTS_API)).status()).toBe(401);
});

test('an account ends its plan and gets its money back @data-check', async ({
	playwright,
	baseURL
}) => {
	const part = () => Math.floor(Math.random() * 254) + 1;
	const extraHTTPHeaders = { 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` };
	const headers = { Origin: baseURL!, 'Content-Type': 'application/json' };
	const session = await playwright.request.newContext({ baseURL, extraHTTPHeaders });
	const giveBack = (back: unknown, from = headers) =>
		session.post(REFUND_API, { headers: from, data: { back } });

	expect((await session.get(REFUND_API)).status()).toBe(401);
	await newAccount(session, headers);
	await session.put('/api/account/adult', { headers, data: { adult: true } });
	expect((await session.get(REFUND_API)).status()).toBe(404);
	expect((await giveBack(0)).status()).toBe(404);
	const bought = await session.post(CHECKOUT_API, {
		headers,
		data: { plan: 'yearly', coversFees: true }
	});
	const id = ((await bought.json()) as PaymentsPage).url.split('#paid/')[1];
	await session.post(NOTICES, { headers: { 'Practice-Signature': 'practice' }, data: { id } });

	// Just paid, so all of it comes back, the covered fees too.
	const { refund } = (await (await session.get(REFUND_API)).json()) as PaymentsRefund;
	expect(refund).toMatchObject({ paid: 5414, back: 5414, currency: 'USD' });

	// Only from our own pages, and only the amount they were shown.
	expect((await giveBack(5414, { ...headers, Origin: 'https://example.com' })).status()).toBe(403);
	expect((await giveBack('all')).status()).toBe(400);
	expect((await giveBack(9999)).status()).toBe(409);
	const ended = await giveBack(5414);
	expect(await ended.json()).toMatchObject({
		subscribed: false,
		subscription: { state: 'ended' }
	});
	expect((await giveBack(5414)).status()).toBe(404);
});
