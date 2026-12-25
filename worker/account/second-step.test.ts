import { runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	CONFIRMED_MS,
	MAX_WRONG_CODES_PER_DAY,
	type SecondStepKey,
	type SecondStepSetUp
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import type { CreateKeyResponse } from '../../src/lib/core/protocol/account/account-keys.ts';
import { Device, signedIn, testEnv } from '../testing/client.ts';
import { localAccounts } from './objects.ts';
import { totpCode, totpStep } from './totp.ts';

const MINUTE = 60_000;
const STEP = '/api/account/second-step';

/** Moves the server's clock on; an app's codes follow it. */
function later(ms: number): void {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });
}

const appCode = (key: string) => totpCode(key, totpStep(Date.now()));
const wrong = (code: string) => (code === '000000' ? '000001' : '000000');
const enter = async (device: Device, code: string) =>
	(await device.post(`${STEP}/enter`, { code })).status;
/** An admin route, open or not. */
const adminPage = async (device: Device) =>
	(await device.post('/api/admin/accounts/list')).status === 200;

async function setUp(device: Device): Promise<{ key: string; codes: string[] }> {
	const { key } = (await (await device.post(`${STEP}/start`)).json()) as SecondStepKey;
	const done = await device.post(`${STEP}/finish`, { code: await appCode(key) });
	expect(done.status).toBe(200);
	return { key, codes: ((await done.json()) as SecondStepSetUp).codes };
}

/** The admin with the step set up, on the device that did it. */
async function adminWithStep() {
	const device = await signedIn(email);
	return { device, ...(await setUp(device)) };
}

// An address of its own for each test, and a clock that moves only by `later`: an app's code
// changes each half minute, which could fall between two steps of a test.
let admins = 0;
let email = '';
beforeEach(() => {
	email = `admin-${++admins}@example.com`;
	later(0);
});
afterEach(() => vi.useRealTimers());

describe('an admin’s second step', () => {
	it('is set up with a code from the app, and then asked of every other device', async () => {
		const other = await signedIn(email);
		const device = await signedIn(email);
		expect((await device.session()).secondStep).toBe('set-up');

		const { key, link } = (await (await device.post(`${STEP}/start`)).json()) as SecondStepKey;
		expect(link).toContain(`secret=${key}&issuer=`);
		const code = await appCode(key);
		expect((await device.post(`${STEP}/finish`, { code: wrong(code) })).status).toBe(400);
		expect((await device.session()).secondStep).toBe('set-up');
		expect((await device.post(`${STEP}/finish`, { code })).status).toBe(200);

		expect(await device.session()).toMatchObject({ admin: true, secondStep: 'done' });
		expect(await adminPage(device)).toBe(true);
		expect(await other.session()).toMatchObject({ admin: false, secondStep: 'enter' });
		expect(await adminPage(other)).toBe(false);
	});

	it('set up again ends the account’s admin keys', async () => {
		const { device } = await adminWithStep();
		const made = await device.post('/api/account/keys', {
			name: 'Agent',
			scopes: ['admin.server:read'],
			expiresAt: Date.now() + 24 * 60 * MINUTE
		});
		const headers = {
			Authorization: `Bearer ${((await made.json()) as CreateKeyResponse).key}`
		};
		const answers = async () => (await new Device().get('/api/admin/status', headers)).status;
		expect(await answers()).toBe(200);
		// Starting changes nothing yet: the old step still stands.
		const { key } = (await (await device.post(`${STEP}/start`)).json()) as SecondStepKey;
		expect(await answers()).toBe(200);
		expect((await device.post(`${STEP}/finish`, { code: await appCode(key) })).status).toBe(200);
		expect(await answers()).toBe(401);
	});

	it('takes each code of the app once', async () => {
		const { key } = await adminWithStep();
		const device = await signedIn(email);
		// The code that set it up is used.
		expect(await enter(device, await appCode(key))).toBe(401);
		later(MINUTE);
		const code = await appCode(key);
		expect(await enter(device, code)).toBe(200);
		expect(await adminPage(device)).toBe(true);
		expect(await enter(await signedIn(email), code)).toBe(401);
	});

	it('takes a backup code once, however it is typed', async () => {
		const { codes } = await adminWithStep();
		expect(new Set(codes).size).toBe(10);
		const device = await signedIn(email);
		expect(await enter(device, codes[0].toLowerCase().replaceAll('-', ' '))).toBe(200);
		expect(await adminPage(device)).toBe(true);
		expect(await enter(await signedIn(email), codes[0])).toBe(401);
	});

	it('stops taking the app’s codes after a day of wrong ones, but not a backup code', async () => {
		const { key, codes } = await adminWithStep();
		later(MINUTE);
		const device = await signedIn(email);
		const right = await appCode(key);
		for (let i = 0; i < MAX_WRONG_CODES_PER_DAY; i++) {
			expect(await enter(device, wrong(right))).toBe(401);
		}
		expect(await enter(device, right)).toBe(429);
		expect(await enter(device, codes[1])).toBe(200);
	});

	it('comes before a change that would get around it', async () => {
		const { key } = await adminWithStep();
		const device = await signedIn(email);
		for (const [method, path] of [
			['POST', `${STEP}/start`],
			['POST', '/api/account/email/start'],
			['PUT', '/api/account/password'],
			['POST', '/api/account/keys'],
			['DELETE', '/api/account']
		]) {
			const answer = await device.fetch(path, { method, body: {} });
			expect(answer.status, path).toBe(403);
			expect(await answer.json()).toMatchObject({ secondStep: true });
		}
		later(MINUTE);
		expect(await enter(device, await appCode(key))).toBe(200);
		expect((await device.post(`${STEP}/start`)).status).toBe(200);
	});

	it('keeps the app in use until a new one shows its code', async () => {
		const { key, device } = await adminWithStep();
		expect((await device.post(`${STEP}/start`)).status).toBe(200);
		later(MINUTE);
		expect(await enter(await signedIn(email), await appCode(key))).toBe(200);
	});

	it('asks to confirm it is you before it is set up', async () => {
		const device = await signedIn(email);
		later(CONFIRMED_MS + MINUTE);
		const answer = await device.post(`${STEP}/start`);
		expect(answer.status).toBe(403);
		expect(await answer.json()).toMatchObject({ confirm: true });
	});

	it('is for admins only', async () => {
		const device = await signedIn('no-admin@example.com');
		expect((await device.post(`${STEP}/start`)).status).toBe(404);
		expect((await device.session()).secondStep).toBeUndefined();
	});

	it('keeps backup codes only as hashes', async () => {
		const { device, codes } = await adminWithStep();
		const rows = await runInDurableObject(localAccounts(testEnv).user(device.id), (_, state) =>
			state.storage.sql.exec('SELECT hash FROM second_step_backup').toArray()
		);
		expect(rows).toHaveLength(10);
		for (const code of codes) {
			expect(JSON.stringify(rows)).not.toContain(code.replaceAll('-', ''));
		}
	});
});
