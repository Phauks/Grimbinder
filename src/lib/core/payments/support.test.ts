import { describe, expect, it } from 'vitest';
import { SUPPORT_AMOUNTS, SUPPORT_LEAST, supportMonths } from './support.ts';

describe('supportMonths', () => {
	it('gives a month of Pro for each month’s price', () => {
		expect(SUPPORT_AMOUNTS.map(supportMonths)).toEqual([2, 5, 10]);
		expect(supportMonths(SUPPORT_LEAST)).toBe(1);
		expect(supportMonths(999)).toBe(1);
	});

	it('gives no more than a year, however much is given', () => {
		expect(supportMonths(6000)).toBe(12);
		expect(supportMonths(100_000)).toBe(12);
	});

	it('gives nothing below a month’s price', () => {
		expect(supportMonths(SUPPORT_LEAST - 1)).toBe(0);
	});
});
