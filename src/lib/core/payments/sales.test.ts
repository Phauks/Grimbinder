import { describe, expect, it } from 'vitest';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import {
	ITEM_PRICES,
	mustBeFree,
	readPrice,
	saleCounts,
	saleRefundUntil,
	saleSum
} from './sales.ts';

const FEES = { rate: 0.029, fixed: 30 };

describe('what a sale is made of', () => {
	it('adds up, and leaves the creator something at every price', () => {
		for (const price of ITEM_PRICES) {
			const { amount, fee, ours, theirs } = saleSum(price, FEES);
			expect(fee + ours + theirs).toBe(amount);
			expect(theirs).toBeGreaterThan(0);
		}
	});
});

describe('a price', () => {
	it('is free or one of those on offer', () => {
		expect(readPrice(null)).toBeNull();
		expect(readPrice(500)).toBe(500);
		for (const other of [0, 1, 499, -500, '500', undefined, {}]) {
			expect(readPrice(other)).toBeUndefined();
		}
	});

	it("can't be put on what is made for Clocktower, a script or a connector", () => {
		expect(mustBeFree('character', BOTC.id)).toBe('game');
		expect(mustBeFree('script', 'hidden-wolves')).toBe('script');
		expect(mustBeFree('connector', undefined)).toBe('connector');
		expect(mustBeFree('game', undefined)).toBeUndefined();
		expect(mustBeFree('theme', undefined)).toBeUndefined();
	});
});

describe('a sale', () => {
	it('made with pretend money never buys what costs real money', () => {
		expect(saleCounts('stripe', 'stripe')).toBe(true);
		expect(saleCounts('stripe-test', 'stripe-test')).toBe(true);
		expect(saleCounts('stripe-test', 'stripe')).toBe(false);
		expect(saleCounts('stripe', 'stripe-test')).toBe(false);
		// A change of payment company keeps what was bought.
		expect(saleCounts('stripe', 'other')).toBe(true);
	});

	it('can be refunded for 14 days after the day it was paid', () => {
		expect(saleRefundUntil(0)).toBe(15 * 24 * 60 * 60 * 1000);
	});
});
