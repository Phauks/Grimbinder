import { describe, expect, it } from 'vitest';
import { fitEvenTabs, fitTabs } from './tabs-fit.ts';

describe('fitTabs', () => {
	it('keeps every tab when the row has room', () => {
		expect(fitTabs([50, 50, 50], 150, 0, 40)).toBe(3);
		expect(fitTabs([50, 50, 50], 160, 5, 40)).toBe(3);
	});

	it('leaves room for the ⋯ button when some move to the menu', () => {
		// Two tabs (105 with the gap) + gap + ⋯ (40) = 150; three tabs (160) would not fit.
		expect(fitTabs([50, 50, 50], 150, 5, 40)).toBe(2);
		expect(fitTabs([50, 50, 50], 120, 5, 40)).toBe(1);
	});

	it('always keeps at least one tab', () => {
		expect(fitTabs([200, 50], 100, 0, 40)).toBe(1);
	});
});

describe('fitEvenTabs', () => {
	it('cuts the row into the shares asked for, whatever the names', () => {
		expect(fitEvenTabs([25, 48, 40], 600, 0, 44, 6)).toEqual({ shares: 6, scale: 1 });
	});
	it('makes the words smaller for a name wider than its share', () => {
		expect(fitEvenTabs([50, 75], 360, 0, 44, 6)).toEqual({ shares: 6, scale: 0.8 });
	});
	it('widens the shares when the words would be too small', () => {
		expect(fitEvenTabs([50, 100], 360, 0, 44, 6)).toEqual({ shares: 5, scale: 0.72 });
	});
	it('moves tabs into ⋯ when even that is too small', () => {
		const { shares, scale } = fitEvenTabs([100, 100, 100, 100], 200, 0, 44, 4);
		expect(shares).toBe(2);
		expect(scale).toBeCloseTo(0.78);
	});
});
