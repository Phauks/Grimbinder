import { describe, expect, it } from 'vitest';
import {
	MAX_CREDITS_NAME,
	SUPPORT_AMOUNTS,
	SUPPORT_LEAST,
	SUPPORT_MOST,
	canSupportWith,
	creditsName,
	supportMonths
} from './support.ts';

describe('supportMonths', () => {
	it('gives a month of Pro for each month’s price', () => {
		expect(SUPPORT_AMOUNTS.map(supportMonths)).toEqual([2, 5, 10]);
		expect(supportMonths(SUPPORT_LEAST)).toBe(1);
		expect(supportMonths(999)).toBe(1);
	});

	it('gives no more than a year, however much is given', () => {
		expect(supportMonths(SUPPORT_MOST)).toBe(12);
		expect(supportMonths(100_000)).toBe(12);
	});

	it('gives nothing below a month’s price', () => {
		expect(supportMonths(SUPPORT_LEAST - 1)).toBe(0);
	});
});

describe('canSupportWith', () => {
	it('takes whole amounts from a month of Pro to a year of it', () => {
		expect(SUPPORT_MOST).toBe(6000);
		for (const cents of [SUPPORT_LEAST, 700, ...SUPPORT_AMOUNTS, SUPPORT_MOST])
			expect(canSupportWith(cents)).toBe(true);
		for (const cents of [400, 550, 6100, NaN, '500']) expect(canSupportWith(cents)).toBe(false);
	});
});

describe('creditsName', () => {
	it('keeps one line, cut to length', () => {
		expect(creditsName('  The  Tuesday\n Table ')).toBe('The Tuesday Table');
		expect(creditsName('🌙'.repeat(60))).toBe('🌙'.repeat(MAX_CREDITS_NAME));
		expect(creditsName('A\u202eB\u0007')).toBe('AB');
	});

	it('is nothing when nothing is left', () => {
		for (const raw of ['', ' \n ', '\u202e', 7, null]) expect(creditsName(raw)).toBeNull();
	});
});
