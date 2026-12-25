import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	CANCEL_API,
	CHECKOUT_API,
	NOTICES_API,
	PAYMENTS_API,
	type PaymentsPage,
	type PaymentsStatus
} from '../../src/lib/core/payments/payments-api.ts';
import { FILE_ROOM } from '../../src/lib/core/payments/plans.ts';
import { TRIAL_DAYS, TRIAL_RECORD_MS } from '../../src/lib/core/payments/trials.ts';
import { userStub } from '../account/objects.ts';
import { reportBox } from '../report-box.ts';
import { signedIn, testEnv, type Device } from '../testing/client.ts';
import { fileRoom, planOf } from './providers.ts';
import { followTrials, trialOffer } from './trials.ts';

const DAY = 86_400_000;
const HERE = new URL('http://localhost');
let made = 0;
type Person = Device & { id: string; email: string };

async function person(email = `trial-${++made}@example.com`): Promise<Person> {
	const device = await signedIn(email);
	await device.put('/api/account/adult', { adult: true });
	return Object.assign(device, { email });
}

const notify = (who: Device, body: object) =>
	who.post(`${NOTICES_API}practice-test`, body, { 'Practice-Signature': 'practice' });
const status = async (who: Device) =>
	(await (await who.get(PAYMENTS_API)).json()) as PaymentsStatus;

/** Starts a trial with a card; the provider then says so. Returns the subscription's id. */
async function tryPro(who: Device, card = `card-${++made}`): Promise<string> {
	const page = await who.post(CHECKOUT_API, { plan: 'monthly', trial: true });
	expect(page.status).toBe(200);
	const id = ((await page.json()) as PaymentsPage).url.split('#paid/')[1];
	expect((await notify(who, { id, card })).status).toBe(204);
	return id;
}

/** What the app would have emailed: a local server writes it to its log. */
function emails() {
	const log = vi.spyOn(console, 'log').mockImplementation(() => {});
	return (to: string) =>
		log.mock.calls.map(([line]) => String(line)).filter((line) => line.includes(`${to}:`));
}
afterEach(() => vi.restoreAllMocks());

describe('the free trial of Pro', () => {
	it('gives Pro at once with nothing paid, and emails the price, the date and how to cancel', async () => {
		const sent = emails();
		const who = await person();
		expect((await status(who)).trial).toBe('open');
		const id = await tryPro(who);
		const { subscribed, subscription, trial } = await status(who);
		expect({ subscribed, trial }).toEqual({ subscribed: true, trial: 'used' });
		expect(subscription).toMatchObject({ trial: true, cancels: false });
		expect(Math.round((subscription!.paidUntil - Date.now()) / DAY)).toBe(TRIAL_DAYS);
		// Said again, nothing more is sent.
		await notify(who, { id });
		const [email, ...more] = sent(who.email).filter((line) => line.includes('free trial'));
		expect(more).toEqual([]);
		expect(email).toContain('$5.00 a month');
		expect(email).toContain('/account#cancel-plan');
		// What they said yes to is in their own copy of their data.
		expect((await userStub(testEnv, who.id).exportAll()).trialAgreed).toMatchObject({
			plan: 'monthly',
			amount: 500,
			currency: 'USD'
		});
	});

	it('keeps the free space until something is paid', async () => {
		const who = await person();
		const id = await tryPro(who);
		const account = userStub(testEnv, who.id);
		expect(await planOf(testEnv, HERE, account)).toBe('trial');
		expect(await fileRoom(testEnv, HERE, account)).toBe(FILE_ROOM.free);
		const now = Date.now();
		const [kept] = await account.subscriptions();
		await account.keepSubscription({ ...kept, id, trial: false }, now + 1);
		expect(await fileRoom(testEnv, HERE, account)).toBe(FILE_ROOM.pro);
	});

	it('goes on to its end once cancelled, and nothing renews', async () => {
		const who = await person();
		await tryPro(who);
		await who.post(CANCEL_API, {});
		const { subscribed, subscription } = await status(who);
		expect(subscribed).toBe(true);
		expect(subscription).toMatchObject({ trial: true, cancels: true });
	});

	it('is once for each card, and one that had it is never charged', async () => {
		const [first, second] = [await person(), await person()];
		await tryPro(first, 'shared-card');
		await tryPro(second, 'shared-card');
		const { subscribed, subscription, trial } = await status(second);
		expect(subscribed).toBe(false);
		expect(subscription).toMatchObject({ state: 'ended' });
		expect(trial).toBe('used');
		expect((await second.session()).user!.notices).toMatchObject([{ trial: 'used' }]);
	});

	it('is once for each mailbox, also after the account is deleted', async () => {
		const name = `trial-again-${++made}`;
		const who = await person(`${name}@example.com`);
		await tryPro(who);
		await reportBox(testEnv).forget(who.id);
		const again = await person(`${name}+two@example.com`);
		expect((await status(again)).trial).toBe('used');
		const refused = await again.post(CHECKOUT_API, { plan: 'monthly', trial: true });
		expect(refused.status).toBe(409);
		// They can still buy it.
		expect((await again.post(CHECKOUT_API, { plan: 'monthly' })).status).toBe(200);
	});

	it('stops at so many a month, and is off without its secret or at none', async () => {
		const who = await person();
		await tryPro(await person());
		const ask = (env: object, url = HERE) =>
			trialOffer({ ...testEnv, ...env }, url, who.id, [], Date.now());
		expect(await ask({})).toBe('open');
		expect(await ask({ TRIALS_A_MONTH: '1' })).toBe('full');
		expect(await ask({ TRIALS_A_MONTH: '0' })).toBeUndefined();
		expect(await ask({}, new URL('https://saloon.example'))).toBeUndefined();
	});

	it('is of the monthly plan', async () => {
		const who = await person();
		const refused = await who.post(CHECKOUT_API, { plan: 'yearly', trial: true });
		expect(refused.status).toBe(400);
	});

	it('says so by email and in the app before the first payment, once, unless it was cancelled', async () => {
		const [who, leaving] = [await person(), await person()];
		await tryPro(who);
		await tryPro(leaving);
		await leaving.post(CANCEL_API, {});
		const sent = emails();
		const { paidUntil } = (await status(who)).subscription!;
		await followTrials(testEnv, paidUntil - 3 * DAY, HERE);
		expect(sent(who.email)).toEqual([]);
		await followTrials(testEnv, paidUntil - 2.5 * DAY, HERE);
		await followTrials(testEnv, paidUntil - 1.5 * DAY, HERE);
		expect(sent(who.email)).toHaveLength(1);
		expect(sent(who.email)[0]).toContain('$5.00 a month');
		expect((await who.session()).user!.notices).toMatchObject([
			{ trial: 'ends', until: paidUntil, amount: 500, currency: 'USD', every: 'month' }
		]);
		expect(sent(leaving.email)).toEqual([]);
	});

	it('ends when the first payment never comes through, so nothing is charged later', async () => {
		const who = await person();
		const id = await tryPro(who);
		const over = Date.now() - 1000;
		await notify(who, { id, state: 'late', paidUntil: over });
		// For a few days the card is tried again, and they keep Pro.
		expect((await status(who)).subscribed).toBe(true);
		await followTrials(testEnv, over + 2 * DAY, HERE);
		expect((await status(who)).subscription).toMatchObject({ state: 'late' });
		await followTrials(testEnv, over + 3 * DAY, HERE);
		expect(await status(who)).toMatchObject({
			subscribed: false,
			subscription: { state: 'ended' }
		});
	});

	it('forgets who had one a year after it ended', async () => {
		const who = await person();
		await tryPro(who);
		const { paidUntil } = (await status(who)).subscription!;
		const now = Date.now();
		const offer = () => trialOffer(testEnv, HERE, who.id, [], now);
		await followTrials(testEnv, paidUntil + TRIAL_RECORD_MS - 1, HERE);
		expect(await offer()).toBe('used');
		await followTrials(testEnv, paidUntil + TRIAL_RECORD_MS, HERE);
		expect(await offer()).toBe('open');
	});
});
