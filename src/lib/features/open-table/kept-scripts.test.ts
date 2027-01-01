import { afterEach, describe, expect, it, vi } from 'vitest';
import { startAgain, type KeptScripts } from './kept-scripts.ts';

const kept = (change: Partial<KeptScripts>): KeptScripts => ({
	table: 't',
	source: {} as KeptScripts['source'],
	on: true,
	at: Date.now(),
	...change
});

describe('the scripts of a table its people come back to', () => {
	afterEach(() => void vi.useRealTimers());

	it('start again after a refresh, and ask again once the room may have rested', () => {
		vi.useFakeTimers();
		const ran = kept({});
		expect(startAgain(ran)).toBe(true);
		expect(startAgain({ ...ran, on: false })).toBe(false);
		vi.advanceTimersByTime(24 * 60 * 60 * 1000);
		expect(startAgain(ran)).toBe(false);
	});
});
