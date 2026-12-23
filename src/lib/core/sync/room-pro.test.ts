import { describe, expect, it } from 'vitest';
import { followPaying, hasPro, PRO_GRACE_MS } from './room-pro.ts';

describe("a game's Pro", () => {
	it('is there while someone with a plan plays, and not otherwise', () => {
		expect(hasPro(followPaying(undefined, [], 0), 0)).toBe(false);
		expect(followPaying(undefined, ['ann'], 0)).toEqual({ payer: 'ann' });
		expect(hasPro({ payer: 'ann' }, 1e12)).toBe(true);
	});

	it('stays with the first who brought it, then passes to the next', () => {
		expect(followPaying({ payer: 'ann' }, ['bob', 'ann'], 0)).toEqual({ payer: 'ann' });
		expect(followPaying({ payer: 'ann' }, ['bob'], 0)).toEqual({ payer: 'bob' });
	});

	it('runs out ten minutes after the last one goes, counted from when they went', () => {
		const gone = followPaying({ payer: 'ann' }, [], 1000);
		expect(gone).toEqual({ payer: 'ann', until: 1000 + PRO_GRACE_MS });
		expect(followPaying(gone, [], 5000)).toEqual(gone);
		expect(hasPro(gone, 999 + PRO_GRACE_MS)).toBe(true);
		expect(hasPro(gone, 1000 + PRO_GRACE_MS)).toBe(false);
		expect(followPaying(gone, [], 1000 + PRO_GRACE_MS)).toEqual({});
	});

	it('goes on when they come back in time', () => {
		const gone = followPaying({ payer: 'ann' }, [], 0);
		expect(followPaying(gone, ['ann'], 60_000)).toEqual({ payer: 'ann' });
	});
});
