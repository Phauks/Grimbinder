import { describe, expect, it } from 'vitest';
import { SCHEDULE_DAYS_AHEAD } from '#lib/core/schedule/schedule.ts';
import {
	dayKey,
	defaultStart,
	partsOf,
	scheduleDays,
	scheduleTimes,
	startOf
} from './schedule-when.ts';

describe('scheduled game Date and Time', () => {
	const now = new Date(2026, 11, 18, 20, 7).getTime();

	it('offers today and the days ahead a game may be set', () => {
		const days = scheduleDays(now);
		expect(days).toHaveLength(SCHEDULE_DAYS_AHEAD + 1);
		expect(dayKey(days[0])).toBe('2026-12-18');
		expect(dayKey(days[14])).toBe('2027-01-01');
	});

	it('offers every quarter hour', () => {
		const times = scheduleTimes();
		expect(times).toHaveLength(96);
		expect(times[1]).toBe(15);
		expect(times.at(-1)).toBe(23 * 60 + 45);
	});

	it('makes a start from a date and time, and back', () => {
		const at = startOf('2026-12-24', 19 * 60 + 30);
		expect(new Date(at)).toEqual(new Date(2026, 11, 24, 19, 30));
		expect(partsOf(at)).toEqual({ day: '2026-12-24', minutes: 19 * 60 + 30 });
		expect(partsOf(new Date(2026, 11, 24, 19, 37).getTime()).minutes).toBe(19 * 60 + 30);
	});

	it('starts a new game at 7 pm, tomorrow once that has passed', () => {
		expect(new Date(defaultStart(now))).toEqual(new Date(2026, 11, 19, 19));
		expect(new Date(defaultStart(new Date(2026, 11, 18, 9).getTime()))).toEqual(
			new Date(2026, 11, 18, 19)
		);
	});
});
