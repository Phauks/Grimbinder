import { describe, expect, it } from 'vitest';
import { mailbox, monthStart, remindsNow } from './trials.ts';

const DAY = 86_400_000;

describe('the free trial', () => {
	it('knows one mailbox however its address is written', () => {
		expect(mailbox('Fern.Vale+two@Gmail.com')).toBe('fernvale@gmail.com');
		expect(mailbox('fern.vale@googlemail.com')).toBe('fernvale@gmail.com');
		// Elsewhere a dot can be someone else's address.
		expect(mailbox('Fern.Vale+two@example.com')).toBe('fern.vale@example.com');
	});

	it('reminds at least two days ahead, whatever hour of the night the job runs', () => {
		const ends = 100 * DAY;
		for (let hour = 0; hour < 24; hour++) {
			const nights = Array.from(
				{ length: 8 },
				(_, i) => ends - 8 * DAY + i * DAY + hour * 3_600_000
			);
			const first = nights.find((night) => remindsNow(ends, night))!;
			expect(ends - first).toBeGreaterThanOrEqual(2 * DAY);
			expect(ends - first).toBeLessThan(3 * DAY);
		}
		expect(remindsNow(ends, ends)).toBe(false);
	});

	it('counts by calendar month', () => {
		expect(monthStart(Date.UTC(2027, 0, 31, 23))).toBe(Date.UTC(2027, 0));
	});
});
