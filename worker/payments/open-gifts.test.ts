import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	GIFT_REFUND_API,
	GIFT_SEND_API,
	GIFTS_API,
	NOTICES_API,
	OPEN_GIFT_API,
	OPEN_GIFT_USE_API,
	type GiftsStatus,
	type GiveAsk,
	type OpenGiftLook,
	type PaymentsPage
} from '../../src/lib/core/payments/payments-api.ts';
import { canTakeBack } from '../../src/lib/core/payments/gifts.ts';
import { hasLink } from '../../src/lib/core/payments/open-gifts.ts';
import { deleteAccount } from '../account/delete.ts';
import { userStub } from '../account/objects.ts';
import { friendBook } from '../friends/routes.ts';
import { reportBox } from '../report-box.ts';
import { Device, goPro, signedIn, testEnv } from '../testing/client.ts';
import { endOldData } from '../time-limits.ts';

type Person = Device & { id: string };
const DAY_MS = 86_400_000;
const HERE = new URL('http://localhost/');
let made = 0;

async function person(name: string): Promise<Person> {
	const it = await signedIn(`open-${name.toLowerCase()}-${++made}@example.com`, `${name}${made}`);
	await it.put('/api/account/adult', { adult: true });
	return it;
}

const notify = (who: Device, gift: string) =>
	who.post(`${NOTICES_API}practice-test`, { gift }, { 'Practice-Signature': 'practice' });

/** Pays for a gift; the provider then says so. Returns it as its buyer sees it. */
async function give(giver: Device, ask: Partial<GiveAsk>) {
	const page = await giver.post(GIFTS_API, { plan: 'monthly', ...ask });
	expect(page.status).toBe(200);
	const id = ((await page.json()) as PaymentsPage).url.split('/').at(-1)!;
	expect((await notify(giver, id)).status).toBe(204);
	return (await givenBy(giver)).find((gift) => gift.id === id)!;
}
const givenBy = async (giver: Device) =>
	((await (await giver.get(GIFTS_API)).json()) as GiftsStatus).given;
const look = async (who: Device, gift: unknown) =>
	(await (await who.post(OPEN_GIFT_API, { gift })).json()) as OpenGiftLook;
const use = async (who: Device, gift: unknown) =>
	(await (await who.post(OPEN_GIFT_USE_API, { gift })).json()) as OpenGiftLook;

/** What the app would have emailed: a local server writes it to its log. */
function emails() {
	const log = vi.spyOn(console, 'log').mockImplementation(() => {});
	return (to: string) =>
		log.mock.calls.map(([line]) => String(line)).filter((line) => line.includes(`${to}:`));
}
afterEach(() => vi.restoreAllMocks());

describe('Pro as a gift by link', () => {
	it('shows anyone with the link what it is, and starts for whoever uses it first', async () => {
		const [giver, first, second] = [await person('Ash'), await person('Bay'), await person('Cat')];
		const gift = await give(giver, { way: 'link', for: 'My sister', message: 'Happy birthday!' });
		expect(gift).toMatchObject({ to: '', open: { way: 'link', for: 'My sister', used: false } });
		const { username } = (await giver.session()).user!;
		const { secret } = gift.open!;
		const seen = { state: 'open', from: username, message: 'Happy birthday!', months: 1 };
		expect(await look(new Device(), secret)).toEqual(seen);
		expect((await new Device().post(OPEN_GIFT_USE_API, { gift: secret })).status).toBe(401);
		expect(await use(first, secret)).toMatchObject({ state: 'mine', until: expect.any(Number) });
		expect(await first.session()).toMatchObject({ pro: true, user: { given: { from: username } } });
		// Pressed twice, it is still one month.
		const until = (await first.session()).user!.given!.until;
		expect(await use(first, secret)).toMatchObject({ state: 'mine', until });
		expect(await use(second, secret)).toEqual({ state: 'used' });
		expect(await second.session()).toMatchObject({ pro: false });
		const [after] = await givenBy(giver);
		const name = (await first.session()).user!.username;
		expect(after).toMatchObject({ to: name, open: { for: 'My sister', used: true } });
		expect(after.open).not.toHaveProperty('secret');
	});

	it('works only once it is paid for, and says nothing of one that isn’t there', async () => {
		const giver = await person('Dew');
		await giver.post(GIFTS_API, { way: 'link', plan: 'monthly' });
		expect(await givenBy(giver)).toEqual([]);
		for (const wrong of ['nothing', '', undefined, 5, null])
			expect(await look(giver, wrong)).toEqual({ state: 'unknown' });
	});

	it('is not for the one who bought it, nor a suspended account', async () => {
		const [giver, other] = [await person('Elm'), await person('Fir')];
		const { secret } = (await give(giver, { way: 'link' })).open!;
		expect(await use(giver, secret)).toMatchObject({ state: 'yours' });
		expect(await giver.session()).toMatchObject({ pro: false });
		const suspend = { until: null, rule: 'spam' as const, reason: 'x', at: 1 };
		await userStub(testEnv, other.id).moderate({ suspend });
		expect((await other.post(OPEN_GIFT_USE_API, { gift: secret })).status).not.toBe(200);
		expect(await look(new Device(), secret)).toMatchObject({ state: 'open' });
	});

	it('waits while they pay for Pro', async () => {
		const [giver, other] = [await person('Gum'), await person('Hay')];
		await goPro(other);
		const { secret } = (await give(giver, { way: 'link' })).open!;
		const used = await use(other, secret);
		expect(used).toMatchObject({ state: 'mine', months: 1 });
		expect(used).not.toHaveProperty('until');
		expect((await other.session()).user!.gift).toMatchObject({ months: 1 });
	});

	it('stops when it is paid back, before or after it is used', async () => {
		const [giver, other] = [await person('Ivy'), await person('Jay')];
		const unused = await give(giver, { way: 'link' });
		expect((await giver.post(GIFT_REFUND_API, { id: unused.id })).status).toBe(200);
		expect(await look(other, unused.open!.secret)).toEqual({ state: 'unknown' });
		// A late notice of the payment brings nothing back.
		await notify(giver, unused.id);
		expect(await look(other, unused.open!.secret)).toEqual({ state: 'unknown' });

		const used = await give(giver, { way: 'link' });
		await use(other, used.open!.secret);
		expect((await giver.post(GIFT_REFUND_API, { id: used.id })).status).toBe(200);
		expect(await other.session()).toMatchObject({ pro: false });
		expect(await look(other, used.open!.secret)).toEqual({ state: 'used' });
	});

	it('can be had back however old it is, until it is used', () => {
		const gift = { paid: 500, refunded: 0, paidAt: 0 };
		expect(canTakeBack(gift, 400 * DAY_MS, true)).toBe(true);
		expect(canTakeBack(gift, 400 * DAY_MS)).toBe(false);
		expect(canTakeBack({ ...gift, refunded: 500 }, 0, true)).toBe(false);
	});

	it('still works when the giver’s account goes, and no longer says who or what', async () => {
		const [giver, first, second] = [await person('Kit'), await person('Lux'), await person('May')];
		const used = await give(giver, { way: 'link', message: 'Hello' });
		await use(first, used.open!.secret);
		const { secret } = (await give(giver, { way: 'link', message: 'Hello' })).open!;
		expect(await deleteAccount(testEnv, HERE, giver.id)).toBeUndefined();
		expect((await first.session()).user!.given!.from).toBe('');
		expect(await look(second, secret)).toMatchObject({ state: 'open', from: '', message: '' });
		expect(await use(second, secret)).toMatchObject({ state: 'mine', from: '' });
		expect(await second.session()).toMatchObject({ pro: true });
	});

	it('hides who and what they wrote after a block', async () => {
		const [giver, other] = [await person('Nod'), await person('Oak')];
		const { secret } = (await give(giver, { way: 'link', message: 'Hello' })).open!;
		await friendBook(testEnv, other.id).block(giver.id, 1);
		expect(await look(other, secret)).toMatchObject({ state: 'open', from: '', message: '' });
	});
});

describe('Pro as a gift by email', () => {
	it('emails the link once it is paid for, once, and again when asked', async () => {
		const sent = emails();
		const [giver, other] = [await person('Pip'), await person('Quill')];
		const to = `friend-${++made}@example.com`;
		const gift = await give(giver, { way: 'email', to, message: 'For game night.' });
		await notify(giver, gift.id);
		const [email, ...more] = sent(to);
		expect(more).toEqual([]);
		expect(email).toContain(`${(await giver.session()).user!.username} gave you`);
		expect(email).toContain('For game night.');
		expect(email).toContain(`/your-gift#${gift.open!.secret}`);
		expect(gift.open).toMatchObject({ way: 'email', for: to, canSend: true });
		expect(gift.open).not.toHaveProperty('unsent');
		expect((await other.post(GIFT_SEND_API, { id: gift.id })).status).toBe(404);
		expect((await giver.post(GIFT_SEND_API, { id: gift.id })).status).toBe(200);
		expect((await giver.post(GIFT_SEND_API, { id: gift.id })).status).toBe(200);
		expect(sent(to)).toHaveLength(3);
		expect((await giver.post(GIFT_SEND_API, { id: gift.id })).status).toBe(409);
		// Used, the address goes.
		await use(other, gift.open!.secret);
		expect((await givenBy(giver))[0].open).toMatchObject({ used: true, for: '' });
	});

	it('says neither who nor what to someone after a block, and doesn’t tell the buyer', async () => {
		const sent = emails();
		const [giver, other] = [await person('Zed'), await person('Abe')];
		const { username } = (await giver.session()).user!;
		const { email: to } = (await other.session()).user!;
		await friendBook(testEnv, giver.id).blockedBy(other.id, true);
		const gift = await give(giver, { way: 'email', to: to.toUpperCase(), message: 'Hello again' });
		const [email] = sent(to.toUpperCase());
		expect(email).toContain('A friend gave you');
		expect(email).not.toContain(username);
		expect(email).not.toContain('Hello again');
		expect(gift.open).toMatchObject({ used: false, canSend: true });
		expect(gift.open).not.toHaveProperty('unsent');
	});

	it('checks the address and the words', async () => {
		const giver = await person('Rue');
		const { email } = (await giver.session()).user!;
		const ask = async (given: object) =>
			(await giver.post(GIFTS_API, { way: 'email', plan: 'monthly', to: 'a@b.example', ...given }))
				.status;
		expect(await ask({ to: 'nobody' })).toBe(400);
		expect(await ask({ to: email.toUpperCase() })).toBe(400);
		expect(await ask({ message: 'See evil.example/now' })).toBe(400);
		expect(await ask({ message: 'send nudes' })).toBe(422);
		expect(await ask({ message: 'x'.repeat(201) })).toBe(400);
		expect(await ask({ message: 5 })).toBe(400);
		expect(await ask({ way: 'post' })).toBe(400);
	});

	it('knows a link from ordinary words', () => {
		for (const link of ['www.x', 'go to site.com', 'https://a', 'пример.рф'])
			expect(hasLink(link)).toBe(true);
		for (const words of ['Hi... enjoy!', 'Only 3.5 days', 'See you at 8.30.', ''])
			expect(hasLink(words)).toBe(false);
	});

	it('forgets the address after a month, and the gift still works', async () => {
		emails();
		const giver = await person('Sol');
		const { open } = await give(giver, { way: 'email', to: `old-${++made}@example.com` });
		await reportBox(testEnv).dropOldOpenGifts(Date.now() + 1);
		expect((await givenBy(giver))[0].open).toMatchObject({ for: '', secret: open!.secret });
		expect((await givenBy(giver))[0].open).not.toHaveProperty('canSend');
		expect(await look(new Device(), open!.secret)).toMatchObject({ state: 'open' });
	});

	it('is dropped each night when nobody paid for it', async () => {
		const giver = await person('Tam');
		const page = await giver.post(GIFTS_API, {
			way: 'email',
			plan: 'monthly',
			to: 'late@example.com'
		});
		const id = ((await page.json()) as PaymentsPage).url.split('/').at(-1)!;
		await endOldData(testEnv, Date.now() + 29 * DAY_MS + 1000);
		await notify(giver, id);
		expect((await givenBy(giver))[0]?.open).toBeUndefined();
	});
});

it('tells a friend in the app what came with their gift, once', async () => {
	const [giver, friend] = [await person('Una'), await person('Val')];
	await friendBook(testEnv, giver.id).befriend(friend.id, 1);
	await friendBook(testEnv, friend.id).befriend(giver.id, 1);
	const gift = await give(giver, { way: 'friend', to: friend.id, message: 'Enjoy!' });
	expect(gift.open).toBeUndefined();
	const { notices } = (await friend.session()).user!;
	expect(notices).toMatchObject([{ action: 'give-pro', message: 'Enjoy!' }]);
	await deleteAccount(testEnv, HERE, giver.id);
	const [notice] = (await friend.session()).user!.notices!;
	expect(notice).toMatchObject({ from: '' });
	expect(notice).not.toHaveProperty('message');
});

it('lists the gifts by link in "Download my data", without who used them', async () => {
	const [giver, other] = [await person('Wren'), await person('Yew')];
	await use(other, (await give(giver, { way: 'link', for: 'Sam' })).open!.secret);
	const data = await (await giver.get('/api/account/export')).text();
	expect(JSON.parse(data).gifts.byLink).toMatchObject([{ way: 'link', for: 'Sam', used: true }]);
	expect(data).not.toContain(other.id);
});
