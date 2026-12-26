import { describe, expect, it, vi } from 'vitest';
import type { LastPayment, PaymentProvider } from './payment-provider.ts';
import { refundAndEnd, refundQuote } from './refunds.ts';
import type { KeptSubscription, SubscriptionStore } from './subscriptions.ts';

const at = (date: string) => Date.parse(date);

/** A payment for the time from one date to another. */
function payment(from: string, until: string, over: Partial<LastPayment> = {}): LastPayment {
	return {
		id: 'p1',
		paidAt: at(from),
		paid: 5414,
		currency: 'USD',
		refunded: 0,
		from: at(from),
		until: at(until),
		...over
	};
}
const year = (over?: Partial<LastPayment>) => payment('2026-08-30', '2027-08-30', over);
const month = (over?: Partial<LastPayment>) =>
	payment('2026-12-02', '2027-01-02', { paid: 570, ...over });

describe('what comes back', () => {
	it.each([
		['the day it is paid', '2026-08-30T00:00Z'],
		['the end of the 14th day', '2026-09-13T23:59Z']
	])('all of it: %s', (_name, now) => {
		expect(refundQuote(year(), at(now))).toMatchObject({ back: 5414 });
		expect(refundQuote(year(), at(now)).months).toBeUndefined();
	});

	it.each([
		['the first month', '2026-09-14T00:00Z', 1, 4963],
		['the last moment of a month', '2026-12-29T23:59Z', 4, 3609],
		['a new month begins', '2026-12-30T00:00Z', 5, 3158],
		['a month without that day begins on its last', '2027-02-28T00:00Z', 7, 2256],
		['the last month', '2027-08-01T00:00Z', 12, 0],
		['a year that has run out', '2028-01-01T00:00Z', 12, 0]
	])('a year’s whole months left: %s', (_name, now, used, back) => {
		expect(refundQuote(year(), at(now))).toMatchObject({ months: { used, of: 12 }, back });
	});

	it('nothing of a month, however long the month', () => {
		const back = (paid: LastPayment, now: string) => refundQuote(paid, at(now)).back;
		expect(back(month(), '2026-12-16T23:00Z')).toBe(570);
		expect(back(month(), '2026-12-17T00:00Z')).toBe(0);
		expect(back(payment('2027-02-28', '2027-03-31'), '2027-03-20')).toBe(0);
		expect(back(payment('2027-01-31', '2027-02-28'), '2027-02-20')).toBe(0);
	});

	it('a renewal like any payment, by when it was paid', () => {
		const late = year({ paidAt: at('2026-09-10') });
		expect(refundQuote(late, at('2026-09-20')).back).toBe(5414);
	});

	it('never what has gone back already', () => {
		expect(refundQuote(month({ refunded: 100 }), at('2026-12-03')).back).toBe(470);
		expect(refundQuote(year({ refunded: 3609 }), at('2026-12-22')).back).toBe(0);
		expect(refundQuote(year({ refunded: 5000 }), at('2026-12-22')).back).toBe(0);
	});
});

describe('giving it back', () => {
	const now = at('2026-12-22');
	const subscription = { provider: 'one', id: 's1' } as KeptSubscription;
	const store = {} as SubscriptionStore;

	/** A provider that notes what it is told, in order. */
	function provider(paid: LastPayment | undefined) {
		const done: unknown[] = [];
		const it = {
			id: 'one',
			lastPayment: async () => paid && { ...paid },
			subscriptionOf: async () => undefined,
			refund: vi.fn(async (_payment: LastPayment, amount: number) => {
				done.push(amount);
				paid!.refunded += amount;
			}),
			cancel: vi.fn(async (_id: string, when: string) => void done.push(when)),
			find: async () => undefined
		};
		return { it, done, port: it as unknown as PaymentProvider };
	}

	it('sends the money, then ends the plan', async () => {
		const { port, done } = provider(year());
		expect(await refundAndEnd(port, subscription, store, 3609, now)).toBe(true);
		expect(done).toEqual([3609, 'now']);
	});

	it('does nothing when the amount isn’t the one they were shown', async () => {
		const { port, done } = provider(year());
		expect(await refundAndEnd(port, subscription, store, 4061, now)).toBe(false);
		expect(done).toEqual([]);
	});

	it('ends a plan that owes nothing, or was never paid for, with no refund', async () => {
		for (const paid of [year({ refunded: 5414 }), undefined]) {
			const { port, done } = provider(paid);
			expect(await refundAndEnd(port, subscription, store, 0, now)).toBe(true);
			expect(done).toEqual(['now']);
		}
	});

	it('pays once when ending the plan fails and is tried again', async () => {
		const { it: from, port, done } = provider(year());
		from.cancel.mockRejectedValueOnce(new Error('down'));
		await expect(refundAndEnd(port, subscription, store, 3609, now)).rejects.toThrow('down');
		expect(await refundAndEnd(port, subscription, store, 3609, now)).toBe(false);
		expect(await refundAndEnd(port, subscription, store, 0, now)).toBe(true);
		expect(done).toEqual([3609, 'now']);
	});

	it('keeps the plan when the money can’t be sent', async () => {
		const { it: from, port, done } = provider(year());
		from.refund.mockRejectedValue(new Error('refused'));
		await expect(refundAndEnd(port, subscription, store, 3609, now)).rejects.toThrow('refused');
		expect(done).toEqual([]);
	});
});
