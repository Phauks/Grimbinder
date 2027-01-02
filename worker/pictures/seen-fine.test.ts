import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PictureState } from '../../src/lib/core/protocol/pictures/picture-check.ts';
import { SEEN_FINE_MS, SeenFine } from './seen-fine.ts';

afterEach(() => void vi.useRealTimers());

describe('the pictures a room found fine', () => {
	const asking = (state: PictureState = 'fine') => vi.fn(() => Promise.resolve(state));

	it('are asked about once for everyone who loads them, and again a few minutes later', async () => {
		vi.useFakeTimers();
		const seen = new SeenFine();
		const ask = asking();
		const all = await Promise.all(Array.from({ length: 10 }, () => seen.state('a', ask)));
		expect(new Set(all)).toEqual(new Set(['fine']));
		expect(ask).toHaveBeenCalledTimes(1);
		await seen.state('b', ask);
		expect(ask).toHaveBeenCalledTimes(2);
		vi.advanceTimersByTime(SEEN_FINE_MS);
		expect(await seen.state('a', asking('removed'))).toBe('removed');
	});

	it('are only the fine ones, and never one an admin looks at', async () => {
		const seen = new SeenFine();
		expect(await seen.state('a', asking('held'))).toBe('held');
		expect(await seen.state('a', asking())).toBe('fine');
		seen.askAlways('a');
		expect(await seen.state('a', asking('held'))).toBe('held');
		await seen.state('a', asking());
		expect(await seen.state('a', asking('removed'))).toBe('removed');
	});

	it('are asked about again after the check failed', async () => {
		const seen = new SeenFine();
		await expect(seen.state('a', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
		expect(await seen.state('a', asking())).toBe('fine');
	});
});
