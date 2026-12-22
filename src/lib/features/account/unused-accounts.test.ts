import { describe, expect, it } from 'vitest';
import { SWEEP_DAYS, sweptTonight, unusedStep } from './unused-accounts.ts';

const DAY = 24 * 60 * 60 * 1000;
const now = 2000 * DAY;

describe('unusedStep', () => {
	it('keeps an account used in the last two years', () => {
		expect(unusedStep({ usedAt: now - 729 * DAY, warnedAt: null }, now)).toBe('keep');
	});

	it('warns first, whatever the account has been unused for', () => {
		expect(unusedStep({ usedAt: now - 730 * DAY, warnedAt: null }, now)).toBe('warn');
		expect(unusedStep({ usedAt: 0, warnedAt: null }, now)).toBe('warn');
	});

	it('deletes only a month after the warning', () => {
		const usedAt = now - 800 * DAY;
		expect(unusedStep({ usedAt, warnedAt: now - DAY }, now)).toBe('keep');
		expect(unusedStep({ usedAt, warnedAt: now - SWEEP_DAYS * DAY + 60_000 }, now)).toBe('delete');
	});

	it('keeps a warned account that was used again', () => {
		expect(unusedStep({ usedAt: now - DAY, warnedAt: now - 40 * DAY }, now)).toBe('keep');
	});
});

describe('sweptTonight', () => {
	it('looks at each account exactly once in every round', () => {
		for (const id of ['amber-owl-lake-iron-fern', 'z', 'a1b2c3']) {
			const nights = Array.from({ length: SWEEP_DAYS }, (_, n) => sweptTonight(id, now + n * DAY));
			expect(nights.filter(Boolean)).toHaveLength(1);
		}
	});
});
