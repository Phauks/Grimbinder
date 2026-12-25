import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { afterDawn, dayNumber } from './night-order.ts';

describe('afterDawn', () => {
	const sheet = testGameData().nightSheet;

	// Land Boss: all players learn who the Land Boss is on day 1.
	// Doomsday Train: everyone knows the Doomsday Train is in play.
	it('lists TPI’s announcement steps after Dawn', () => {
		expect(afterDawn(sheet, 'first')).toEqual(['doomsdaytrain', 'landboss']);
		expect(afterDawn(sheet, 'other')).toEqual(['doomsdaytrain']);
	});

	it('is empty when a sheet has no Dawn', () => {
		expect(afterDawn({ firstNight: ['outlaw'], otherNight: [] }, 'first')).toEqual([]);
	});
});

describe('dayNumber', () => {
	it('counts the days started', () => {
		expect(dayNumber({ pastDays: [] })).toBe(0);
		expect(dayNumber({ pastDays: [{}, {}] })).toBe(2);
	});
});
