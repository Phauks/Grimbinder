import { describe, expect, it } from 'vitest';
import {
	GIFT_REFUND_API,
	GIFTS_API,
	NOTICES_API,
	type GiftsStatus,
	type PaymentsPage
} from '../../src/lib/core/payments/payments-api.ts';
import { canTakeBack } from '../../src/lib/core/payments/gifts.ts';
import { deleteAccount } from '../account/delete.ts';
import { userStub } from '../account/objects.ts';
import { friendBook } from '../friends/routes.ts';
import { paymentProviders } from './providers.ts';
import { goPro, signedIn, testEnv, type Device } from '../testing/client.ts';

type Person = Device & { id: string };
let made = 0;

async function person(name: string): Promise<Person> {
	return signedIn(`gift-${name.toLowerCase()}-${++made}@example.com`, `${name}${made}`);
}

/** Someone 18 or over, and their friend. */
async function friends(): Promise<[Person, Person]> {
	const [giver, friend] = [await person('Hazel'), await person('Rowan')];
	await giver.put('/api/account/adult', { adult: true });
	await friendBook(testEnv, giver.id).befriend(friend.id, 1);
	await friendBook(testEnv, friend.id).befriend(giver.id, 1);
	return [giver, friend];
}

const told = (giver: Device, gift: string) =>
	giver.post(`${NOTICES_API}practice-test`, { gift }, { 'Practice-Signature': 'practice' });

/** Pays for a gift; the provider then says so. Returns the payment's id. */
async function give(giver: Device, to: Person, plan = 'monthly'): Promise<string> {
	const page = await giver.post(GIFTS_API, { way: 'friend', to: to.id, plan });
	expect(page.status).toBe(200);
	const id = ((await page.json()) as PaymentsPage).url.split('#gave/')[1];
	expect((await told(giver, id)).status).toBe(204);
	return id;
}
const giftsOf = async (giver: Device) =>
	((await (await giver.get(GIFTS_API)).json()) as GiftsStatus).given;
const DAY_MS = 86_400_000;

describe('Pro for a friend', () => {
	it('starts at once, and tells them who from and until when', async () => {
		const [giver, friend] = await friends();
		expect(await friend.session()).toMatchObject({ pro: false });
		const id = await give(giver, friend, 'yearly');
		const { pro, user } = await friend.session();
		expect(pro).toBe(true);
		const { username } = (await giver.session()).user!;
		expect(user!.given).toMatchObject({ from: username });
		const days = (user!.given!.until! - Date.now()) / DAY_MS;
		expect(days).toBeGreaterThanOrEqual(365);
		expect(days).toBeLessThan(368);
		expect(user!.notices).toMatchObject([
			{ action: 'give-pro', from: username, months: 12, until: user!.given!.until }
		]);
		// The provider says so again: nothing more starts, and nobody is told twice.
		await told(giver, id);
		expect((await friend.session()).user).toMatchObject({
			given: user!.given!,
			notices: [{ action: 'give-pro' }]
		});
		expect(await giftsOf(giver)).toMatchObject([
			{ id, to: (await friend.session()).user!.username, months: 12, paid: 5000, back: 5000 }
		]);
		expect(await giver.session()).toMatchObject({ pro: false });
	});

	it('waits while they pay for Pro, and starts when that is over', async () => {
		const [giver, friend] = await friends();
		const plan = await goPro(friend);
		await give(giver, friend);
		let { user } = await friend.session();
		expect(user!.given).toBeUndefined();
		expect(user!.gift).toMatchObject({ months: 1 });
		expect(user!.notices![0]).not.toHaveProperty('until');
		await friend.post(
			`${NOTICES_API}practice-test`,
			{ id: plan, state: 'ended' },
			{ 'Practice-Signature': 'practice' }
		);
		expect(await friend.session()).toMatchObject({ pro: true });
		({ user } = await friend.session());
		expect(user!.given!.from).toBeTruthy();
		expect(user!.gift).toBeUndefined();
	});

	it('goes one after another when two friends give it', async () => {
		const [giver, friend] = await friends();
		await give(giver, friend);
		await give(giver, friend, 'yearly');
		expect((await friend.session()).user).toMatchObject({ gift: { months: 12 } });
	});

	it('comes back in full, which ends it and says so', async () => {
		const [giver, friend] = await friends();
		const id = await give(giver, friend);
		expect((await friend.post(GIFT_REFUND_API, { id })).status).toBe(404);
		expect((await giver.post(GIFT_REFUND_API, { id })).status).toBe(200);
		const [gift] = await giftsOf(giver);
		expect(gift).toMatchObject({ refunded: true });
		expect(gift.back).toBeUndefined();
		const { pro, user } = await friend.session();
		expect(pro).toBe(false);
		expect(user!.notices!.at(-1)).toMatchObject({ action: 'take-pro' });
		expect((await giver.post(GIFT_REFUND_API, { id })).status).toBe(409);
		// A late notice of the payment brings nothing back.
		await told(giver, id);
		expect(await friend.session()).toMatchObject({ pro: false });
	});

	it('can be had back to the end of the 14th day', () => {
		const paidAt = Date.parse('2026-12-01T12:00Z');
		const gift = { paid: 500, refunded: 0, paidAt };
		expect(canTakeBack(gift, paidAt + 15 * DAY_MS - 1)).toBe(true);
		expect(canTakeBack(gift, paidAt + 15 * DAY_MS)).toBe(false);
		expect(canTakeBack({ ...gift, refunded: 500 }, paidAt)).toBe(false);
	});

	it('is only for a friend, from someone 18 or over who is not suspended', async () => {
		const [giver, friend] = await friends();
		const stranger = await person('Linden');
		const to = (id: unknown, plan = 'monthly') =>
			giver.post(GIFTS_API, { way: 'friend', to: id, plan });
		expect((await to(stranger.id)).status).toBe(403);
		expect((await to(undefined)).status).toBe(403);
		expect((await to(friend.id, 'weekly')).status).toBe(400);
		expect(
			(await friend.post(GIFTS_API, { way: 'friend', to: giver.id, plan: 'monthly' })).status
		).toBe(403);
		const suspend = { until: null, rule: 'spam' as const, reason: 'x', at: 1 };
		await userStub(testEnv, giver.id).moderate({ suspend });
		expect((await to(friend.id)).status).toBe(403);
	});

	it('is paid back when the friend’s account is gone before it is paid', async () => {
		const [giver, friend] = await friends();
		const page = await giver.post(GIFTS_API, { way: 'friend', to: friend.id, plan: 'monthly' });
		const id = ((await page.json()) as PaymentsPage).url.split('#gave/')[1];
		await userStub(testEnv, friend.id).deleteAccount();
		await told(giver, id);
		expect(await giftsOf(giver)).toMatchObject([{ to: '', refunded: true }]);
	});

	it('is paid back when the giver’s own account is gone before it is paid', async () => {
		const [giver, friend] = await friends();
		const page = await giver.post(GIFTS_API, { way: 'friend', to: friend.id, plan: 'monthly' });
		const id = ((await page.json()) as PaymentsPage).url.split('#gave/')[1];
		expect(await deleteAccount(testEnv, new URL('http://localhost/'), giver.id)).toBeUndefined();
		await told(friend, id);
		const provider = paymentProviders(testEnv, new URL('http://localhost/'))[0];
		expect(await provider.findGift(id)).toMatchObject({ paid: 500, refunded: 500 });
		expect(await friend.session()).toMatchObject({ pro: false });
	});

	it('hides both names once either has blocked the other', async () => {
		const [giver, friend] = await friends();
		await give(giver, friend);
		await friendBook(testEnv, friend.id).block(giver.id, 1);
		await friendBook(testEnv, giver.id).blockedBy(friend.id, true);
		expect(await giftsOf(giver)).toMatchObject([{ to: '' }]);
		const { pro, user } = await friend.session();
		expect(pro).toBe(true);
		expect(user).toMatchObject({ given: { from: '' }, notices: [{ from: '' }] });
	});

	it('forgets who gave it once it is over, in the notice too', async () => {
		const [giver, friend] = await friends();
		const id = await give(giver, friend);
		const kept = userStub(testEnv, friend.id);
		await kept.use(Date.now());
		expect((await kept.profile())!.notices).toMatchObject([{ from: giver.id }]);
		await kept.use(Date.now() + 40 * DAY_MS);
		expect((await kept.profile())!.notices).toMatchObject([{ from: '' }]);
		// The gift itself stays known, so a late notice of the payment starts nothing.
		await told(giver, id);
		expect((await kept.profile())!.given!.from).toBe('');
	});

	it('leaves the notice of Pro an admin gave alone', async () => {
		const { id } = await person('Aspen');
		const kept = userStub(testEnv, id);
		await kept.moderate({ tell: { at: 1, action: 'give-pro', reason: 'Testing' } });
		await kept.use(Date.now());
		const [notice] = (await kept.profile())!.notices!;
		expect(notice).toMatchObject({ action: 'give-pro', reason: 'Testing' });
		expect(notice).not.toHaveProperty('from');
	});

	it('keeps no name with the friend: a new username shows at once', async () => {
		const [giver, friend] = await friends();
		await give(giver, friend);
		const kept = await userStub(testEnv, friend.id).profile();
		expect(kept!.given!.from).toBe(giver.id);
		const username = `Renamed-${giver.id.slice(0, 8)}`;
		expect((await giver.put('/api/account/username', { username })).status).toBe(200);
		const { user } = await friend.session();
		expect(user!.given!.from).toBe(username);
		expect(user!.notices![0]).toMatchObject({ from: username });
	});

	it('stays with the friend when the giver’s account goes, without the name', async () => {
		const [giver, friend] = await friends();
		const id = await give(giver, friend);
		await deleteAccount(testEnv, new URL('http://localhost/'), giver.id);
		await told(giver, id);
		const { pro, user } = await friend.session();
		expect(pro).toBe(true);
		expect(user!.given!.from).toBe('');
	});
});
