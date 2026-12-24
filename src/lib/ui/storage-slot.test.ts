import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORED_KEYS } from '../../../scripts/lib/stored-keys.ts';

const store = new Map<string, string>();
const storage = {
	getItem: (key: string) => store.get(key) ?? null,
	setItem: (key: string, value: string) => void store.set(key, value),
	removeItem: (key: string) => void store.delete(key)
} as Storage;

/** Both modules as a page that loads now has them. */
async function page() {
	vi.resetModules();
	return { ...(await import('./storage-slot.ts')), ...(await import('./storage-places.ts')) };
}

const KEY = 'grim-games:library';

beforeEach(() => {
	store.clear();
	globalThis.localStorage = storage;
});

describe('each account keeps its things in its own place', () => {
	it('gives the first account what the device had', async () => {
		const before = await page();
		expect(before.inPlace(KEY)).toBe(KEY);
		expect(before.isPlaceOf('ann')).toBe(true);
		expect((await page()).inPlace(KEY)).toBe(KEY);
	});

	it('gives a second account an empty place of its own', async () => {
		const first = await page();
		first.isPlaceOf('ann');
		expect(first.isPlaceOf('bob')).toBe(false);
		first.moveTo('bob');
		const second = await page();
		expect(second.isPlaceOf('bob')).toBe(true);
		expect(second.isPlaceOf('ann')).toBe(false);
		expect(second.inPlace(KEY)).toBe(`@bob:${KEY}`);
		expect(second.nameHere(KEY)).toBeUndefined();
		expect(second.nameHere(`@bob:${KEY}`)).toBe(KEY);
		expect(second.nameHere(`@cat:${KEY}`)).toBeUndefined();
	});

	it('finds the same things again on switching back, and on signing in again', async () => {
		const first = await page();
		first.isPlaceOf('ann');
		first.moveTo('bob');
		(await page()).moveTo('ann');
		expect((await page()).inPlace(KEY)).toBe(KEY);
		(await page()).moveTo(undefined);
		const signedOut = await page();
		expect(signedOut.inPlace(KEY)).toBe(KEY);
		expect(signedOut.isPlaceOf('bob')).toBe(false);
	});

	it("keeps what is the device's in one place", async () => {
		const first = await page();
		first.isPlaceOf('ann');
		first.moveTo('bob');
		const second = await page();
		expect(second.inPlace('grim-games:call-devices:v1')).toBe('grim-games:call-devices:v1');
		expect(second.inPlace('grim-games:collapsed:rules')).toBe('grim-games:collapsed:rules');
		expect(second.nameHere('grim-games:collapsed:rules')).toBe('grim-games:collapsed:rules');
	});

	it("names only things that never follow the account as the device's", async () => {
		const { DEVICE_WIDE } = await page();
		for (const name of DEVICE_WIDE) {
			const key = [name, `${name}*`].find((one) => one in STORED_KEYS);
			expect(key && STORED_KEYS[key].home, name).toBe('device');
		}
	});

	it("lets a deleted account's place go", async () => {
		const first = await page();
		first.isPlaceOf('ann');
		expect(first.forgetPlaceOf('bob')).toBe('@bob:');
		// The first account's is the device's own: it stays, for whoever signs in next.
		expect(first.forgetPlaceOf('ann')).toBeUndefined();
		expect(first.isPlaceOf('bob')).toBe(true);
	});

	it('stays put when nothing can be stored', async () => {
		globalThis.localStorage = {
			getItem: () => null,
			setItem: () => {
				throw new Error('blocked');
			}
		} as unknown as Storage;
		const blocked = await page();
		expect(blocked.isPlaceOf('ann')).toBe(true);
		expect(blocked.moveTo('bob')).toBe(false);
	});
});
