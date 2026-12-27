import { describe, expect, it } from 'vitest';
import { billOf, costOf, costParts, monthCallGb } from './usage-costs.ts';
import { usageMonth, usageMonths } from './usage-protocol.ts';

const GB = 1e9;

describe('what an account costs', () => {
	it('is each part at full price', () => {
		const numbers = { calls: 100 * GB, files: GB, items: GB, recordings: 10 * GB, emails: 1000 };
		const parts = costParts(numbers, '2026-12');
		expect(parts.calls).toBeCloseTo(5);
		expect(parts.files).toBeCloseTo(0.03);
		expect(parts.recordings).toBeCloseTo(0.15);
		expect(parts.emails).toBeCloseTo(0.35);
		expect(costOf(numbers, '2026-12')).toBeCloseTo(5.53);
		expect(costOf({}, '2026-12')).toBe(0);
	});

	it('takes the dearer storage from March 2027', () => {
		expect(costOf({ files: 100 * GB }, '2027-02')).toBeCloseTo(1.5);
		expect(costOf({ files: 100 * GB }, '2027-03')).toBeCloseTo(1.85);
	});
});

describe('what the month costs', () => {
	const rows = [
		{ account: 'a', numbers: { calls: 600 * GB, files: 8 * GB, emails: 2000 } },
		{ account: '', numbers: { calls: 500 * GB, emails: 2000 } }
	];
	it('is only what goes past the free amounts, which everyone shares', () => {
		expect(billOf(rows, '2026-12')).toBeCloseTo(100 * 0.05 + 1000 * 0.00035);
		expect(billOf(rows.slice(0, 1), '2026-12')).toBe(0);
	});
	it("goes by Cloudflare's own figure for calls when there is one", () => {
		expect(monthCallGb(rows)).toBe(1100);
		expect(billOf(rows, '2026-12', 1200)).toBeCloseTo(200 * 0.05 + 0.35);
	});
});

describe('the months kept', () => {
	it('are six, over the new year too', () => {
		const now = Date.UTC(2027, 1, 28, 23);
		expect(usageMonths(now)).toEqual([
			'2026-09',
			'2026-10',
			'2026-11',
			'2026-12',
			'2027-01',
			'2027-02'
		]);
		expect(usageMonth(Date.UTC(2026, 11, 31), 1)).toBe('2026-11');
	});
});
