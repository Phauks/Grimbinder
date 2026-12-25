import { describe, expect, it } from 'vitest';
import {
	CHECKOUT_API,
	PAYMENTS_API,
	type PaymentsStatus
} from '../../src/lib/core/payments/payments-api.ts';
import { PracticePayments } from './adapters/practice.ts';
import { signedIn, testEnv } from '../testing/client.ts';
import { adminsOnly } from './providers.ts';
import { handlePayments } from './routes.ts';

describe('a sandbox on a real site', () => {
	const site = 'https://saloon.example';
	const practice = new PracticePayments();

	it('is for admins to try, and real sales or a local server are for everyone', () => {
		const real = new URL(site);
		expect(adminsOnly({ id: 'stripe-test' }, real)).toBe(true);
		expect(adminsOnly({ id: 'stripe' }, real)).toBe(false);
		expect(adminsOnly(practice, new URL('http://localhost'))).toBe(false);
	});

	it('sells nothing to anyone else, whose test card would be free Pro', async () => {
		const player = await signedIn('sandbox-player@example.com');
		await player.put('/api/account/adult', { adult: true });
		const env = {
			...testEnv,
			PAYMENT_PROVIDER: 'stripe-test',
			STRIPE_KEY: 'sk_test_none',
			STRIPE_NOTICE_SECRET: 'whsec_none',
			STRIPE_PRICES: 'monthly=price_none'
		};
		const ask = (path: string, body?: object) => {
			const url = new URL(path, site);
			const headers = { Cookie: player.cookie!, Origin: site, 'Content-Type': 'application/json' };
			const init = body && { method: 'POST', body: JSON.stringify(body) };
			return handlePayments(new Request(url, { ...init, headers }), env, url);
		};
		const status = (await (await ask(PAYMENTS_API))!.json()) as PaymentsStatus;
		expect(status).toMatchObject({ subscribed: false, plans: [] });
		expect((await ask(CHECKOUT_API, { plan: 'monthly' }))!.status).toBe(400);
	});
});
