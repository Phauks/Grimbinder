import { expect, describe, it } from 'vitest';
import {
	CHECKOUT_API,
	GIFT_REFUND_API,
	GIFTS_API,
	NOTICES_API,
	PAYMENTS_API,
	SUPPORT_API,
	type GiftsStatus,
	type PaymentsPage,
	type PaymentsStatus
} from '../../src/lib/core/payments/payments-api.ts';
import { userStub } from '../account/objects.ts';
import { goPro, signedIn, testEnv, type Device } from '../testing/client.ts';

let made = 0;

async function adult(): Promise<Device & { id: string }> {
	const person = await signedIn(`support-${++made}@example.com`, `Support${made}`);
	await person.put('/api/account/adult', { adult: true });
	return person;
}

/** The provider says the payment came through. */
const told = (person: Device, what: object) =>
	person.post(`${NOTICES_API}practice-test`, what, { 'Practice-Signature': 'practice' });

/** Gives once; returns the payment's id. */
async function giveOnce(person: Device, amount: number): Promise<string> {
	const page = await person.post(SUPPORT_API, { amount });
	expect(page.status).toBe(200);
	const gift = ((await page.json()) as PaymentsPage).url.split('#thanks/')[1];
	expect((await told(person, { gift })).status).toBe(204);
	return gift;
}
const giftsOf = async (person: Device) =>
	(await (await person.get(GIFTS_API)).json()) as GiftsStatus;

describe('supporting the app', () => {
	it('once gives a month of Pro for each $5, and says why they have it', async () => {
		const person = await adult();
		const id = await giveOnce(person, 2500);
		const { pro, user } = await person.session();
		expect(pro).toBe(true);
		expect(user!.given).toMatchObject({ from: '', support: true });
		expect(user!.notices).toMatchObject([{ action: 'give-pro', support: true, months: 5 }]);
		// Again changes nothing.
		await told(person, { gift: id });
		expect((await person.session()).user!.notices).toHaveLength(1);
		const { given } = await giftsOf(person);
		expect(given).toMatchObject([{ id, to: '', support: true, months: 5, paid: 2500, back: 2500 }]);

		// All of it comes back, and the Pro it gave ends.
		expect((await person.post(GIFT_REFUND_API, { id })).status).toBe(200);
		const after = await person.session();
		expect(after.pro).toBe(false);
		expect(after.user!.notices!.at(-1)).toMatchObject({ action: 'take-pro', support: true });
	});

	it('once gives a year at most, after any Pro they pay for', async () => {
		const person = await adult();
		await goPro(person);
		await giveOnce(person, 100_000);
		const { user } = await person.session();
		expect(user!.gift).toEqual({ from: '', support: true, months: 12 });
		expect(user).not.toHaveProperty('given');
	});

	it.each([499, 0, -500, 550, 1_000_000, '500', null])('once can’t be %s cents', async (amount) => {
		expect((await (await adult()).post(SUPPORT_API, { amount })).status).toBe(400);
	});

	it('is for people 18 or over, as Pro is', async () => {
		const person = await signedIn(`support-${++made}@example.com`, `Support${made}`);
		expect((await person.post(SUPPORT_API, { amount: 500 })).status).toBe(403);
	});

	it('monthly is a plan of its own, never a gift or a free trial', async () => {
		const person = await adult();
		const { plans } = await giftsOf(person);
		expect(plans.map(({ plan }) => plan)).toEqual(['monthly', 'yearly']);
		const asked = { plan: 'support-25', trial: true };
		expect((await person.post(CHECKOUT_API, asked)).ok).toBe(false);

		const page = await person.post(CHECKOUT_API, { plan: 'support-25' });
		const id = ((await page.json()) as PaymentsPage).url.split('#paid/')[1];
		await told(person, { id });
		expect(await person.session()).toMatchObject({ pro: true });
		const status = (await (await person.get(PAYMENTS_API)).json()) as PaymentsStatus;
		expect(status).toMatchObject({ subscribed: true, subscription: { plan: 'support-25' } });
		expect(status.plans.find(({ plan }) => plan === 'support-25')).toMatchObject({ amount: 2500 });
	});

	it('is in the download without naming anyone', async () => {
		const person = await adult();
		await giveOnce(person, 500);
		const { gifts } = await userStub(testEnv, person.id).exportAll();
		expect(gifts.received).toMatchObject([{ from: '', support: true, months: 1 }]);
	});
});
