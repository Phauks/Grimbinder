import { beforeAll, expect, describe, it, vi } from 'vitest';
import {
	CANCEL_API,
	CHECKOUT_API,
	CREDITS_API,
	CREDITS_NAME_API,
	CREDITS_PICTURE_API,
	GIFT_REFUND_API,
	GIFTS_API,
	NOTICES_API,
	PAYMENTS_API,
	SUPPORT_API,
	REFUND_API,
	type CreditsShown,
	type CreditsNameStatus,
	type GiftsStatus,
	type PaymentsPage,
	type PaymentsRefund,
	type PaymentsStatus
} from '../../src/lib/core/payments/payments-api.ts';
import { RENEWAL_GRACE_MS } from '../../src/lib/core/payments/subscriptions.ts';
import { SUPPORT_MOST } from '../../src/lib/core/payments/support.ts';
import type { ProfileResponse } from '../../src/lib/core/protocol/friends/friend-scripts-protocol.ts';
import {
	ADMIN_ACCOUNTS_LIST,
	type AdminAccountList
} from '../../src/lib/core/protocol/account/admin-accounts-protocol.ts';
import { ADMIN_ACT_API } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { deleteAccount } from '../account/delete.ts';
import { accountExport } from '../account/export.ts';
import { userStub } from '../account/objects.ts';
import { ADMIN_EMAIL, Device, goPro, signedIn, testEnv } from '../testing/client.ts';
import { FAIL_MARK, HELD_MARK } from '../testing/picture-checker.ts';
import { PracticePayments } from './adapters/practice.ts';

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
		await giveOnce(person, SUPPORT_MOST);
		const { user } = await person.session();
		expect(user!.gift).toEqual({ from: '', support: true, months: 12 });
		expect(user).not.toHaveProperty('given');
	});

	it.each([400, 499, 0, -500, 550, SUPPORT_MOST + 100, '500', null])(
		'once can’t be %s cents',
		async (amount) => {
			expect((await (await adult()).post(SUPPORT_API, { amount })).status).toBe(400);
		}
	);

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

describe('the mark by a name', () => {
	const markOf = async (person: Device) =>
		((await (await person.get(CREDITS_NAME_API)).json()) as CreditsNameStatus).mark;

	it('says Supporter to who supports the app, Pro to who has Pro, and nothing else', async () => {
		const free = await adult();
		expect(await markOf(free)).toBeUndefined();
		const pro = await adult();
		await goPro(pro);
		expect(await markOf(pro)).toBe('pro');
		const once = await adult();
		const id = await giveOnce(once, 500);
		expect(await markOf(once)).toBe('supporter');
		await once.post(GIFT_REFUND_API, { id, back: 500 });
		expect(await markOf(once)).toBeUndefined();
	});

	it('reaches friends, and everyone on an open profile page, only once it is shown', async () => {
		const once = await adult();
		await giveOnce(once, 500);
		const { username } = (await once.session()).user!;
		const seen = async () =>
			((await (await new Device().get(`/api/profiles/${username}`)).json()) as ProfileResponse).look
				?.mark;
		const keep = (item: object, baseRev: number) =>
			once.put('/api/account/docs/profile/player', { baseRev, body: { store: 'player', item } });
		await keep({ publicProfile: true }, 0);
		expect(await seen()).toBeUndefined();
		await keep({ publicProfile: true, showMark: true }, 1);
		expect(await seen()).toBe('supporter');
	});

	it('only reads: someone who looks starts no waiting gift and asks no payment company', async () => {
		const person = await adult();
		const plan = await goPro(person);
		await giveOnce(person, 500);
		await person.put('/api/account/docs/profile/player', {
			baseRev: 0,
			body: { store: 'player', item: { publicProfile: true, showMark: true } }
		});
		const { username } = (await person.session()).user!;
		const seen = async () =>
			((await (await new Device().get(`/api/profiles/${username}`)).json()) as ProfileResponse)
				.look!;
		expect((await seen()).mark).toBe('supporter');

		// Paid until a moment ago, so its own device would ask the payment company again.
		const account = userStub(testEnv, person.id);
		const [kept] = await account.subscriptions();
		await account.keepSubscription({ ...kept, paidUntil: Date.now() - 1000 }, Date.now() + 1000);
		const find = vi.spyOn(PracticePayments.prototype, 'find');
		await seen();
		expect(find).not.toHaveBeenCalled();
		find.mockRestore();

		await told(person, { id: plan, state: 'ended' });
		await account.keepSubscription({ ...kept, state: 'ended' }, Date.now() + 2000);
		expect((await account.profile())!.gift).toMatchObject({ support: true });
		expect((await seen()).mark).toBeUndefined();
		expect((await account.profile())!.gift).toMatchObject({ support: true });
		// Back on their own device, it starts.
		expect(await person.session()).toMatchObject({ pro: true });
		expect((await seen()).mark).toBe('supporter');
	});
});

/** Only admins are answered until Support opens. */
let reader: Device;
beforeAll(async () => {
	reader = await signedIn(ADMIN_EMAIL);
});

describe('names on the Credits page', () => {
	const shown = async () => {
		const page = (await (await reader.get(CREDITS_API)).json()) as CreditsShown;
		return page.supporters.map((each) => each.name);
	};
	const name = async (person: Device, to: string | null) =>
		person.post(CREDITS_NAME_API, { name: to });

	it('shows only the name a Supporter types, until they take it off', async () => {
		const person = await adult();
		expect(await (await person.get(CREDITS_NAME_API)).json()).toEqual({
			name: null,
			supports: false,
			picture: false,
			mayPicture: false
		});
		expect((await name(person, 'Rowan')).status).toBe(403);

		await giveOnce(person, 500);
		expect(await (await person.get(CREDITS_NAME_API)).json()).toEqual({
			name: null,
			supports: true,
			picture: false,
			mayPicture: true,
			mark: 'supporter'
		});
		expect((await name(person, '   ')).status).toBe(400);
		expect((await name(person, 'pornhub')).status).toBe(422);
		expect(await (await name(person, ' Rowan \n of  Ash ')).json()).toMatchObject({
			name: 'Rowan of Ash'
		});
		expect(await shown()).toContain('Rowan of Ash');
		expect(await accountExport(testEnv as never, person.id)).toMatchObject({
			creditsName: 'Rowan of Ash'
		});

		expect((await name(person, null)).status).toBe(200);
		expect(await shown()).not.toContain('Rowan of Ash');
	});

	it('goes when a one-time payment is refunded', async () => {
		const person = await adult();
		const id = await giveOnce(person, 500);
		await name(person, 'Once Back');
		await person.post(GIFT_REFUND_API, { id });
		expect(await shown()).not.toContain('Once Back');
	});

	it('goes when the money goes back outside the app, unless they also gave once', async () => {
		const [month, both] = [await adult(), await adult()];
		await giveOnce(both, 500);
		for (const [person, as] of [
			[month, 'Sent Back'],
			[both, 'Gave Twice']
		] as const) {
			const page = await person.post(CHECKOUT_API, { plan: 'support-10' });
			const id = ((await page.json()) as PaymentsPage).url.split('#paid/')[1];
			await told(person, { id });
			expect((await name(person, as)).status).toBe(200);
			expect((await told(person, { moneyBack: id })).status).toBe(204);
		}
		expect(await shown()).not.toContain('Sent Back');
		expect(await shown()).toContain('Gave Twice');
	});

	it('goes when a monthly payment is refunded, and stays when it only stops', async () => {
		const [back, stopped] = [await adult(), await adult()];
		for (const [person, as] of [
			[back, 'Month Back'],
			[stopped, 'Month Stopped']
		] as const) {
			const page = await person.post(CHECKOUT_API, { plan: 'support-10' });
			const id = ((await page.json()) as PaymentsPage).url.split('#paid/')[1];
			await told(person, { id });
			expect((await name(person, as)).status).toBe(200);
		}
		const { refund } = (await (await back.get(REFUND_API)).json()) as PaymentsRefund;
		expect((await back.post(REFUND_API, { back: refund!.back })).status).toBe(200);
		await stopped.post(CANCEL_API, {});
		const names = await shown();
		expect(names).not.toContain('Month Back');
		expect(names).toContain('Month Stopped');
	});

	it('comes off without waiting for the payment company', async () => {
		const person = await adult();
		const page = await person.post(CHECKOUT_API, { plan: 'support-10' });
		const id = ((await page.json()) as PaymentsPage).url.split('#paid/')[1];
		await told(person, { id });
		await name(person, 'Off At Once');
		// Paid until yesterday, so the company is asked about it again.
		const account = userStub(testEnv, person.id);
		const [kept] = await account.subscriptions();
		const past = Date.now() - 24 * 60 * 60 * 1000;
		await account.keepSubscription({ ...kept, paidUntil: past }, Date.now() + 1);
		const asked = vi.spyOn(PracticePayments.prototype, 'find').mockRejectedValue(new Error('down'));
		try {
			expect(await (await person.get(CREDITS_NAME_API)).json()).toMatchObject({
				name: 'Off At Once'
			});
			expect((await name(person, null)).status).toBe(200);
			expect(asked).toHaveBeenCalled();
		} finally {
			asked.mockRestore();
		}
		expect(await shown()).not.toContain('Off At Once');
	});

	it('leads an admin to its account', async () => {
		const person = await adult();
		await giveOnce(person, 500);
		await name(person, 'Whose Is This');
		const admin = await signedIn(ADMIN_EMAIL);
		const list = async () => {
			const { accounts } = (await (
				await admin.post(ADMIN_ACCOUNTS_LIST)
			).json()) as AdminAccountList;
			return accounts.find(({ id }) => id === person.id);
		};
		expect(await list()).toMatchObject({ creditsName: 'Whose Is This', hasProfile: true });
		await admin.post(ADMIN_ACT_API, { action: 'clear-profile', account: person.id, rule: 'asked' });
		expect(await list()).not.toHaveProperty('creditsName');
		expect(await shown()).not.toContain('Whose Is This');
	});

	it('goes with the account', async () => {
		const person = await adult();
		await giveOnce(person, 500);
		await name(person, 'Long Gone');
		await deleteAccount(testEnv as never, new URL('http://localhost'), person.id);
		expect(await shown()).not.toContain('Long Gone');
	});
});

describe('pictures on the Credits page', () => {
	const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
	const page = async () => (await (await reader.get(CREDITS_API)).json()) as CreditsShown;
	const show = async (person: Device, on: boolean) => person.post(CREDITS_PICTURE_API, { on });
	const named = async (name: string) =>
		(await page()).supporters.find((each) => each.name === name);

	let uploads = 0;
	async function upload(person: Device, image = PNG): Promise<void> {
		const text = JSON.stringify({ picture: image });
		const body = { ref: 'picture:player', type: 'application/json', text };
		const id = `credits-picture-${++uploads}`;
		const kept = await person.put(`/api/account/docs/media/${id}`, { baseRev: 0, body });
		expect(kept.status).toBe(200);
	}

	it('shows beside a Supporter’s name only while it is on, saying nothing about whose', async () => {
		const person = await adult();
		await giveOnce(person, 500);
		await person.post(CREDITS_NAME_API, { name: 'Pictured' });
		await upload(person);
		expect(await named('Pictured')).toEqual({ name: 'Pictured' });

		expect(await (await show(person, true)).json()).toMatchObject({ picture: true });
		const { picture } = (await named('Pictured'))!;
		expect(picture).toMatch(new RegExp(`^${CREDITS_PICTURE_API}/[0-9a-f-]{36}/\\d+$`));
		expect(picture).not.toContain(person.id);
		const image = await reader.get(picture!);
		expect(image.headers.get('Content-Type')).toBe('image/png');
		expect(await accountExport(testEnv as never, person.id)).toMatchObject({
			creditsPicture: true
		});

		expect((await show(person, false)).status).toBe(200);
		expect(await named('Pictured')).toEqual({ name: 'Pictured' });
		expect((await reader.get(picture!)).status).toBe(404);
	});

	it.each([
		['Held Back', HELD_MARK],
		['Not Looked At', FAIL_MARK]
	])('waits for the check to pass it: %s', async (name, mark) => {
		const person = await adult();
		await giveOnce(person, 500);
		await person.post(CREDITS_NAME_API, { name });
		await upload(person, `data:image/png;base64,${btoa(`\x89PNG\r\n\x1a\n${mark}`)}`);
		await show(person, true);
		const { picture } = (await named(name))!;
		expect((await reader.get(picture!)).status).toBe(404);
	});

	it('answers only admins until Support opens', async () => {
		const person = await adult();
		await giveOnce(person, 500);
		await person.post(CREDITS_NAME_API, { name: 'Admins Only' });
		await upload(person);
		await show(person, true);
		const { picture } = (await named('Admins Only'))!;
		for (const other of [new Device(), person]) {
			expect((await other.get(CREDITS_API)).status).toBe(404);
			expect((await other.get(picture!)).status).toBe(404);
		}
		const image = await reader.get(picture!);
		expect(image.headers.get('X-Robots-Tag')).toBe('noindex');

		// A new key each time it's turned on, so an old link stops working.
		await show(person, false);
		await show(person, true);
		expect((await reader.get(picture!)).status).toBe(404);
		expect((await named('Admins Only'))!.picture).not.toBe(picture);
	});

	it('is only for Supporters and Pro members 18 or over', async () => {
		const free = await adult();
		expect((await show(free, true)).status).toBe(403);
		const person = await adult();
		await giveOnce(person, 500);
		await person.post(CREDITS_NAME_API, { name: 'Grown Up' });
		await upload(person);
		await show(person, true);
		const { picture } = (await named('Grown Up'))!;

		// Taking the answer back turns it off, and it can't be turned on again without it.
		await person.put('/api/account/adult', { adult: false });
		expect(await (await person.get(CREDITS_NAME_API)).json()).toMatchObject({ picture: false });
		expect(await named('Grown Up')).toEqual({ name: 'Grown Up' });
		expect((await reader.get(picture!)).status).toBe(404);
		expect((await show(person, true)).status).toBe(403);
	});

	it('shows a Pro member without a name only while they have Pro', async () => {
		const person = await signedIn(`support-${++made}@example.com`, `Support${made}`);
		await goPro(person);
		await upload(person);
		const before = (await page()).pro.length;
		expect((await show(person, true)).status).toBe(200);
		const { pro } = await page();
		expect(pro).toHaveLength(before + 1);

		const account = userStub(testEnv, person.id);
		const [kept] = await account.subscriptions();
		// Past the days a late renewal still counts.
		const past = Date.now() - 2 * RENEWAL_GRACE_MS;
		await account.keepSubscription({ ...kept, paidUntil: past }, Date.now() + 1);
		expect((await page()).pro).toHaveLength(before);
	});

	it('goes with the account', async () => {
		const person = await adult();
		await giveOnce(person, 500);
		await person.post(CREDITS_NAME_API, { name: 'Gone Picture' });
		await upload(person);
		await show(person, true);
		const { picture } = (await named('Gone Picture'))!;
		await deleteAccount(testEnv as never, new URL('http://localhost'), person.id);
		expect(await named('Gone Picture')).toBeUndefined();
		expect((await reader.get(picture!)).status).toBe(404);
	});
});
