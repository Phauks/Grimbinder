import { describe, expect, it } from 'vitest';
import {
	CHECKOUT_API,
	NOTICES_API,
	PAYMENTS_API,
	SHARED_API,
	SHARED_LEAVE_API,
	type PaymentsPage,
	type PaymentsStatus
} from '../../src/lib/core/payments/payments-api.ts';
import { PLACES_GIVEN_MS } from '../../src/lib/core/payments/shared-plan.ts';
import { friendActionApi } from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { userStub } from '../account/objects.ts';
import { blockAccount, friendBook } from '../friends/routes.ts';
import type { DataCall } from '../shared-data.ts';
import { goPro, signedIn, testEnv, type Device } from '../testing/client.ts';

type Person = Device & { id: string };
let made = 0;

async function person(name: string): Promise<Person> {
	return signedIn(`shared-${name.toLowerCase()}-${++made}@example.com`, `${name}${made}`);
}

async function befriend(a: Person, b: Person): Promise<void> {
	await friendBook(testEnv, a.id).befriend(b.id, 1);
	await friendBook(testEnv, b.id).befriend(a.id, 1);
}

/** The payment company says what happened to a plan. */
const told = (payer: Device, id: string, what: object = {}) =>
	payer.post(`${NOTICES_API}practice-test`, { id, ...what }, { 'Practice-Signature': 'practice' });

/** Someone who pays for a plan for 4 people, and that many friends. */
async function sharing(count: number): Promise<[Person, string, ...Person[]]> {
	const payer = await person('Hazel');
	const friends = await Promise.all(Array.from({ length: count }, () => person('Rowan')));
	for (const friend of friends) await befriend(payer, friend);
	return [payer, await buy(payer), ...friends];
}

async function buy(payer: Person, plan = 'monthly-4'): Promise<string> {
	await payer.put('/api/account/adult', { adult: true });
	const page = await payer.post(CHECKOUT_API, { plan });
	expect(page.status).toBe(200);
	const id = ((await page.json()) as PaymentsPage).url.split('#paid/')[1];
	await told(payer, id);
	return id;
}

const put = (payer: Device, { id }: Person, on = true) => payer.post(SHARED_API, { id, on });
const statusOf = async (device: Device) =>
	(await (await device.get(PAYMENTS_API)).json()) as PaymentsStatus;

const downloadOf = async (device: Device) =>
	(await (await device.get('/api/account/export')).json()) as Record<string, unknown>;

describe('a plan for 4 people', () => {
	it('gives a friend all of Pro, and tells them whose plan it is', async () => {
		const [payer, , friend] = await sharing(1);
		expect(await statusOf(payer)).toMatchObject({ shared: { places: 3, people: [] } });
		expect(await payer.session()).toMatchObject({ pro: true });
		expect(await friend.session()).toMatchObject({ pro: false });

		const done = await put(payer, friend);
		expect(done.status).toBe(200);
		const { username } = (await friend.session()).user!;
		expect(await done.json()).toMatchObject({
			shared: { places: 3, people: [{ id: friend.id, username }] }
		});
		const { pro, user } = await friend.session();
		expect(pro).toBe(true);
		const from = (await payer.session()).user!.username;
		expect(user!.given).toMatchObject({ from, shared: true });
		expect(user!.notices).toMatchObject([{ action: 'give-pro', from, shared: true }]);

		// Again changes nothing, and tells nobody twice.
		expect((await put(payer, friend)).status).toBe(200);
		expect((await friend.session()).user!.notices).toHaveLength(1);
	});

	it('has 3 places beside whoever pays, and a place comes free again', async () => {
		const [payer, , ...friends] = await sharing(4);
		for (const friend of friends.slice(0, 3)) {
			expect((await put(payer, friend)).status).toBe(200);
		}
		expect((await put(payer, friends[3])).status).toBe(409);
		expect(await friends[3].session()).toMatchObject({ pro: false });

		expect((await put(payer, friends[0], false)).status).toBe(200);
		const off = await friends[0].session();
		expect(off.pro).toBe(false);
		expect(off.user!.notices!.at(-1)).toMatchObject({ action: 'take-pro', shared: true });
		expect((await put(payer, friends[3])).status).toBe(200);
		expect(await friends[3].session()).toMatchObject({ pro: true });
	});

	it('goes on with each renewal, and ends for everyone with the plan', async () => {
		const [payer, plan, friend] = await sharing(1);
		await put(payer, friend);
		const before = (await friend.session()).user!.given!.until!;
		await told(payer, plan, { paidUntil: before + 30 * 86_400_000 });
		expect((await friend.session()).user!.given!.until).toBeGreaterThan(before);

		await told(payer, plan, { state: 'ended' });
		const { pro, user } = await friend.session();
		expect(pro).toBe(false);
		expect(user!.notices!.at(-1)).toMatchObject({ action: 'take-pro', shared: true });
		expect((await statusOf(payer)).shared).toBeUndefined();

		// Another plan starts with nobody on it.
		await buy(payer);
		expect(await statusOf(payer)).toMatchObject({ shared: { people: [] } });
		expect(await friend.session()).toMatchObject({ pro: false });
	});

	it('can be left, without telling them what they know', async () => {
		const [payer, , friend] = await sharing(1);
		await put(payer, friend);
		const told = (await friend.session()).user!.notices!.length;
		expect((await friend.post(SHARED_LEAVE_API, {})).status).toBe(200);
		const { pro, user } = await friend.session();
		expect(pro).toBe(false);
		expect(user!.notices ?? []).toHaveLength(told);
		expect(await statusOf(payer)).toMatchObject({ shared: { people: [] } });
	});

	it.each(['remove', 'block'] as const)('ends when either of them does: %s', async (action) => {
		const [payer, , one, other] = await sharing(2);
		await put(payer, one);
		await put(payer, other);
		// By the one who pays, then by the one on the plan.
		expect((await payer.post(friendActionApi(action), { id: one.id })).ok).toBe(true);
		expect((await other.post(friendActionApi(action), { id: payer.id })).ok).toBe(true);
		expect(await one.session()).toMatchObject({ pro: false });
		expect(await other.session()).toMatchObject({ pro: false });
		expect(await statusOf(payer)).toMatchObject({ shared: { people: [] } });
	});

	it('never stops a block when the plan can’t be reached', async () => {
		const [payer, , friend] = await sharing(1);
		await put(payer, friend);
		// The friends' lists answer, and the accounts, which hold the plan, don't.
		const data = testEnv.DATA!;
		const call = async (request: DataCall) => {
			if (request.kind === 'user') throw new Error('gone');
			return data.call(request);
		};
		const callAll = () => Promise.reject(new Error('does not implement'));
		const broken = { ...testEnv, DATA: { ...data, call, callAll } as typeof data };
		await expect(blockAccount(broken, friend.id, payer.id)).rejects.toThrow('gone');
		expect(await friendBook(testEnv, friend.id).apart()).toContain(payer.id);
		expect(await friendBook(testEnv, payer.id).apart()).toContain(friend.id);
		// Until it ends, whoever pays no longer learns the name, in the list or the download.
		expect((await statusOf(payer)).shared!.people).toMatchObject([{ username: '' }]);
		expect(await downloadOf(payer)).toMatchObject({ planPeople: [{ username: '' }] });
		expect(await downloadOf(friend)).toMatchObject({ onPlans: [{ from: '' }] });
	});

	it('can be seen, downloaded and left behind other Pro', async () => {
		const [payer, , friend] = await sharing(1);
		await put(payer, friend);
		const from = (await payer.session()).user!.username;
		const give = { until: null, reason: 'Testing', at: 1 };
		await userStub(testEnv, friend.id).moderate({ give });
		const { user } = await friend.session();
		expect(user).toMatchObject({ given: { reason: 'Testing' }, onPlan: { from } });
		const { onPlans } = await downloadOf(friend);
		expect(onPlans).toEqual([{ from, at: expect.any(Number), until: expect.any(Number) }]);

		expect((await friend.post(SHARED_LEAVE_API, {})).status).toBe(200);
		const after = await friend.session();
		expect(after).toMatchObject({ pro: true, user: { given: { reason: 'Testing' } } });
		expect(after.user).not.toHaveProperty('onPlan');
		expect(await downloadOf(friend)).toMatchObject({ onPlans: [] });
	});

	it('is only for friends, from someone who pays for one', async () => {
		const [payer, , friend] = await sharing(1);
		const stranger = await person('Linden');
		expect((await put(payer, stranger)).status).toBe(403);
		expect((await payer.post(SHARED_API, { id: friend.id })).status).toBe(400);
		expect((await put(friend, payer)).status).toBe(409);
		// The $5 plan is for one person.
		await goPro(friend);
		expect((await put(friend, payer)).status).toBe(409);
		expect((await statusOf(friend)).shared).toBeUndefined();
	});

	it('can’t pass from friend to friend all month', async () => {
		const [payer, , friend] = await sharing(1);
		for (let time = 0; time < 9; time++) {
			expect((await put(payer, friend)).status).toBe(200);
			await put(payer, friend, false);
		}
		expect((await put(payer, friend)).status).toBe(429);
		expect(await friend.session()).toMatchObject({ pro: false });

		// The nightly job forgets them once they are too old to count.
		const kept = userStub(testEnv, payer.id);
		const to = { id: 'later', plan: 'monthly-4' };
		await kept.use(Date.now());
		expect((await kept.planPeople({ add: 'x', to, now: Date.now() })).refused).toBe('often');
		await kept.use(Date.now() + PLACES_GIVEN_MS + 1000);
		expect((await kept.planPeople({ add: 'x', to, now: Date.now() })).refused).toBeUndefined();
	});

	it('has no free trial', async () => {
		const payer = await person('Hazel');
		await payer.put('/api/account/adult', { adult: true });
		const asked = await payer.post(CHECKOUT_API, { plan: 'monthly-4', trial: true });
		expect(asked.ok).toBe(false);
	});
});
