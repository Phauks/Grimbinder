import { afterEach, expect, it, vi } from 'vitest';
import { loadOfficialData, officialData } from './game-data.svelte.ts';

afterEach(() => vi.restoreAllMocks());

// The character data is read once for the whole app, so a read that failed must not be what
// every later screen gets.
it('reads again after a failure, when asked or once the connection is back', async () => {
	let online = false;
	const asked = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		if (!online) throw new TypeError('Failed to fetch');
		const nights = { firstNight: [], otherNight: [] };
		return Response.json(String(input).includes('nightsheet') ? nights : []);
	});
	await expect(loadOfficialData()).rejects.toThrow('Failed to fetch');
	const once = asked.mock.calls.length;
	await expect(loadOfficialData()).rejects.toThrow('Failed to fetch');
	expect(asked.mock.calls.length).toBe(2 * once);
	expect(officialData.current).toBeUndefined();

	online = true;
	window.dispatchEvent(new Event('online'));
	// The rules load beside the files, and take longest.
	await vi.waitFor(() => expect(officialData.current).toBeDefined(), { timeout: 10_000 });
	// Read, it is kept.
	expect(await loadOfficialData()).toBe(officialData.current);
	expect(asked.mock.calls.length).toBe(3 * once);
}, 20_000);
