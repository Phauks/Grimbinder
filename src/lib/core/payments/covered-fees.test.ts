import { describe, expect, it } from 'vitest';
import { coverFees, mayAskToCover, readFees } from './covered-fees.ts';

const STRIPE = { rate: 0.071, fixed: 30 };

describe('covering the payment fees', () => {
	it.each([
		[500, 70, 570],
		[5000, 414, 5414]
	])('for a plan of %i asks %i more, %i in all', (amount, fee, total) => {
		expect(coverFees(amount, STRIPE)).toEqual({ ...STRIPE, fee, total });
	});

	it('is the lowest price that leaves the plan price, by a sum that adds up', () => {
		for (const fees of [STRIPE, { rate: 0.03, fixed: 0 }, { rate: 0.5, fixed: 7 }]) {
			const feeOf = (total: number) => Math.round(total * fees.rate) + fees.fixed;
			for (let amount = 1; amount < 10_000; amount += 7) {
				const { total, fee } = coverFees(amount, fees);
				expect(fee).toBe(feeOf(total));
				expect(total - fee).toBe(amount);
				expect(total - 1 - feeOf(total - 1)).toBeLessThan(amount);
			}
		}
	});

	it('reads the fees from the settings, or none', () => {
		expect(readFees('7.1%+30')).toEqual({ rate: expect.closeTo(0.071), fixed: 30 });
		expect(readFees(' 3 % + 0 ')).toEqual({ rate: 0.03, fixed: 0 });
		for (const wrong of ['', '7.1', '7.1%', '100%+0', '-1%+30', '7%+0.30']) {
			expect(readFees(wrong)).toBeUndefined();
		}
	});

	it('is not asked for where charging for a card is banned', () => {
		expect(['GB', 'DE', 'NO'].map(mayAskToCover)).toEqual([false, false, false]);
		expect(['US', 'PR', 'CA', undefined].map(mayAskToCover)).toEqual([true, true, true, true]);
	});
});
