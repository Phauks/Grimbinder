import { describe, expect, it } from 'vitest';
import { dawnPlaces, daysAfter, sinceDawn } from './dawns.ts';

const dawn = { type: 'DayStarted' };
const other = { type: 'Dusk' };
const back = (days: number) => ({ type: 'DayReopened', days });

describe('the days begun in a game’s log', () => {
	it('counts each New day, and goes back to an earlier count', () => {
		expect(daysAfter(2, dawn)).toBe(3);
		expect(daysAfter(2, other)).toBe(2);
		expect(daysAfter(3, back(1))).toBe(1);
	});

	it('finds where each day still standing began', () => {
		expect(dawnPlaces([[other], [dawn], [other, dawn]])).toEqual([1, 2]);
		// Gone back to Day 1: Day 2's dawn no longer stands, and the next one is Day 2's.
		expect(dawnPlaces([[dawn], [dawn], [back(1)]])).toEqual([0]);
		expect(dawnPlaces([[dawn], [dawn], [back(1)], [dawn]])).toEqual([0, 3]);
		// Several days begun in one step (forward by hand).
		expect(dawnPlaces([[dawn, dawn]])).toEqual([0, 0]);
	});

	it('gives the events since the last dawn, or all of them before the first', () => {
		expect(sinceDawn([other, dawn, other])).toEqual([other]);
		expect(sinceDawn([other, other])).toEqual([other, other]);
	});
});
