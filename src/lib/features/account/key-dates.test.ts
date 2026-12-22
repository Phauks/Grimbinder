import { describe, expect, it } from 'vitest';
import { dateAfter, dateOf, endOfDay, lastDay, startOfDay } from './key-dates.ts';

describe('API key dates', () => {
	it('starts a key at the start of its first day and ends it after its last', () => {
		const start = startOfDay('2027-01-04')!;
		expect(dateOf(start)).toBe('2027-01-04');
		expect(new Date(start).getHours()).toBe(0);
		const end = endOfDay('2027-04-04')!;
		expect(dateOf(end)).toBe('2027-04-05');
		expect(lastDay(end)).toBe('2027-04-04');
		expect(startOfDay('4 Jan')).toBeUndefined();
	});

	it('counts days on the calendar', () => {
		expect(dateAfter(startOfDay('2026-12-19')!, 90)).toBe('2027-03-19');
		expect(dateAfter(startOfDay('2027-02-28')!, 1)).toBe('2027-03-01');
	});
});
