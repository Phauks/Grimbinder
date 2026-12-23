import { describe, expect, it } from 'vitest';
import {
	budgetLevel,
	costOfGb,
	DEFAULT_VOICE_LIMITS,
	FREE_GB_PER_MONTH,
	gbOf,
	hasRoomToWatch,
	monthForecastGb,
	monthStart,
	voiceLimitsFrom
} from './voice-limits.ts';

describe('voice cost limits', () => {
	it('stops calls before the free allowance runs out, cameras first', () => {
		expect(DEFAULT_VOICE_LIMITS.audioOnlyGb).toBeLessThan(DEFAULT_VOICE_LIMITS.stopGb);
		expect(DEFAULT_VOICE_LIMITS.stopGb).toBeLessThan(FREE_GB_PER_MONTH);
	});

	it('reads the month so far against the limits', () => {
		const limits = DEFAULT_VOICE_LIMITS;
		expect(budgetLevel(0, limits)).toBe('ok');
		expect(budgetLevel(799.9, limits)).toBe('ok');
		expect(budgetLevel(800, limits)).toBe('audio-only');
		expect(budgetLevel(950, limits)).toBe('stop');
		expect(budgetLevel(5000, limits)).toBe('stop');
	});

	it('lets calls go on when the month so far is unknown', () => {
		expect(budgetLevel(undefined, DEFAULT_VOICE_LIMITS)).toBe('ok');
	});

	it('costs nothing until the free allowance is used', () => {
		expect(costOfGb(FREE_GB_PER_MONTH)).toBe(0);
		expect(costOfGb(FREE_GB_PER_MONTH + 100)).toBeCloseTo(5);
	});

	it('works out where the month ends at the rate so far', () => {
		expect(monthForecastGb(200, new Date('2026-12-21T00:00:00Z'))).toBeCloseTo(310);
		// One call an hour into the month is not a month of calls like it.
		expect(monthForecastGb(2, new Date('2026-12-01T01:00:00Z'))).toBeCloseTo(62);
	});

	it('takes watchers into a room call up to its limit', () => {
		const limits = { ...DEFAULT_VOICE_LIMITS, watchers: 3 };
		expect(hasRoomToWatch(0, limits)).toBe(true);
		expect(hasRoomToWatch(2, limits)).toBe(true);
		expect(hasRoomToWatch(3, limits)).toBe(false);
	});

	it('takes limits from the Worker settings and ignores ones that are not numbers above zero', () => {
		expect(voiceLimitsFrom({})).toEqual(DEFAULT_VOICE_LIMITS);
		expect(voiceLimitsFrom({ watchers: '12', audioOnlyGb: '0.5', stopGb: '2' })).toEqual({
			watchers: 12,
			audioOnlyGb: 0.5,
			stopGb: 2
		});
		expect(voiceLimitsFrom({ watchers: 'lots', audioOnlyGb: '-1', stopGb: '' })).toEqual(
			DEFAULT_VOICE_LIMITS
		);
		expect(voiceLimitsFrom({ watchers: '7.9' }).watchers).toBe(7);
	});

	it('never stops calls before cameras go off', () => {
		expect(voiceLimitsFrom({ audioOnlyGb: '900', stopGb: '100' })).toMatchObject({
			audioOnlyGb: 900,
			stopGb: 900
		});
	});

	it('counts the month from its first day in UTC and GB as billed', () => {
		expect(monthStart(new Date('2026-12-17T17:45:08Z')).toISOString()).toBe(
			'2026-12-01T00:00:00.000Z'
		);
		expect(gbOf(1_500_000_000)).toBe(1.5);
	});
});
