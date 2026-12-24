import { describe, expect, it } from 'vitest';
import { markStreamerMode, streamerModeMarked } from './streamer-mark.ts';

/** A Cache Storage kept in memory. */
function fakeStorage() {
	const caches = new Map<string, Map<string, Response>>();
	return {
		has: async (name: string) => caches.has(name),
		open: async (name: string) => {
			if (!caches.has(name)) caches.set(name, new Map());
			const entries = caches.get(name)!;
			return {
				put: async (key: string, value: Response) => void entries.set(key, value),
				match: async (key: string) => entries.get(key),
				delete: async (key: string) => entries.delete(key)
			};
		}
	} as unknown as CacheStorage;
}

describe('the Streamer mode mark', () => {
	it('is read by the worker once on, and gone once off', async () => {
		const store = fakeStorage();
		expect(await streamerModeMarked(store)).toBe(false);
		await markStreamerMode(store, true);
		expect(await streamerModeMarked(store)).toBe(true);
		await markStreamerMode(store, false);
		expect(await streamerModeMarked(store)).toBe(false);
	});

	it('leaves notifications as they are when storage is blocked', async () => {
		const blocked = {
			has: () => Promise.reject(new Error('blocked')),
			open: () => Promise.reject(new Error('blocked'))
		} as unknown as CacheStorage;
		await expect(markStreamerMode(blocked, true)).resolves.toBeUndefined();
		expect(await streamerModeMarked(blocked)).toBe(false);
	});
});
