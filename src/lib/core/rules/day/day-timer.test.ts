/**
 * The day timer: Trevor's rule of thumb (2026-10-17), 30 seconds per living player.
 */
import { describe, expect, it } from 'vitest';
import {
	DAY_SECONDS_PER_ALIVE,
	DAY_SECONDS_PER_ALIVE_CHOICES,
	DAY_SECONDS_PER_ALIVE_MAX,
	DAY_SECONDS_PER_ALIVE_MIN,
	adjust,
	dayTimer,
	elapsed,
	formatClock,
	isFresh,
	isOver,
	isRunning,
	parseSharedTimer,
	parsePublicTimer,
	dayLeft,
	pause,
	relength,
	remaining,
	reset,
	shown,
	start
} from './day-timer.ts';

describe('day timer', () => {
	it('starts at 30 seconds per living player', () => {
		expect(dayTimer(7).durationMs).toBe(210_000);
		expect(formatClock(dayTimer(7).durationMs)).toBe('3:30');
		expect(dayTimer(0).durationMs).toBe(30_000);
		// A fixed length stays the same however many live (Trevor, 2026-12-22).
		expect(dayTimer(7, 30, 5).durationMs).toBe(300_000);
		expect(dayTimer(3, 30, 5).durationMs).toBe(300_000);
	});

	it('starts at the chosen time per living player (Trevor, 2026-10-19)', () => {
		expect(dayTimer(10, 45).durationMs).toBe(450_000);
		expect(formatClock(dayTimer(10, 45).durationMs)).toBe('7:30');
		// Never shorter than one step.
		expect(dayTimer(1, 5).durationMs).toBe(30_000);
	});

	it('counts down while running, holds while paused, and resets', () => {
		let t = start(dayTimer(2), 1_000);
		expect(isRunning(t)).toBe(true);
		expect(remaining(t, 11_000)).toBe(50_000);
		t = pause(t, 11_000);
		expect(remaining(t, 99_000)).toBe(50_000);
		t = start(t, 100_000);
		expect(remaining(t, 150_000)).toBe(0);
		expect(remaining(t, 999_000)).toBe(0);
		t = reset(t);
		expect(isFresh(t)).toBe(true);
		expect(remaining(t, 0)).toBe(60_000);
	});

	it('does not start once time is up', () => {
		const done = pause(start(dayTimer(1), 0), 40_000);
		expect(start(done, 50_000)).toBe(done);
	});

	it('changes length by 30 seconds, down to 0:00 but never below the time used', () => {
		expect(adjust(dayTimer(2), 1, 0).durationMs).toBe(90_000);
		// Taking it down to 0 ends the time (Trevor, 2026-11-15), which calls Back to town.
		expect(adjust(dayTimer(2), -5, 0).durationMs).toBe(0);
		expect(isOver(adjust(dayTimer(2), -2, 0), 0)).toBe(true);
		const running = start(dayTimer(4), 0);
		expect(adjust(running, -10, 100_000).durationMs).toBe(100_000);
		expect(remaining(adjust(running, -10, 100_000), 100_000)).toBe(0);
	});

	it('gives all the time added after it ended, however long ago that was', () => {
		// A phone asleep past 0:00 wakes minutes later: 30 more seconds are 30 seconds.
		const over = adjust(start(dayTimer(2), 0), 1, 400_000);
		expect(isRunning(over)).toBe(true);
		expect(remaining(over, 400_000)).toBe(30_000);
		expect(remaining(adjust(pause(start(dayTimer(2), 0), 400_000), 2, 0), 0)).toBe(60_000);
	});

	it('counting up, changes the time used by 30 seconds, never below 0:00', () => {
		const t = dayTimer(4);
		expect(elapsed(adjust(t, 1, 0, 'up'), 0)).toBe(30_000);
		expect(adjust(t, 1, 0, 'up').durationMs).toBe(t.durationMs);
		expect(elapsed(adjust(t, -1, 0, 'up'), 0)).toBe(0);
		const running = start(t, 0, 'up');
		const later = adjust(running, 2, 10_000, 'up');
		expect(isRunning(later)).toBe(true);
		expect(elapsed(later, 10_000)).toBe(70_000);
		expect(elapsed(later, 15_000)).toBe(75_000);
		expect(elapsed(adjust(running, -1, 10_000, 'up'), 10_000)).toBe(0);
	});

	it('shows m:ss, rounding up', () => {
		expect(formatClock(0)).toBe('0:00');
		expect(formatClock(1)).toBe('0:01');
		expect(formatClock(59_001)).toBe('1:00');
		expect(formatClock(605_000)).toBe('10:05');
	});

	// Trevor, 2026-10-17: the timer can count up instead.
	it('counts up from 0:00 past the target, which it still marks', () => {
		let t = start(dayTimer(1), 0, 'up');
		expect(shown(t, 10_400, 'up')).toBe('0:10');
		expect(shown(t, 10_400, 'down')).toBe('0:20');
		expect(isOver(t, 29_000)).toBe(false);
		expect(isOver(t, 30_000)).toBe(true);
		expect(shown(t, 95_000, 'up')).toBe('1:35');
		t = pause(t, 95_000);
		// Counting up resumes past the target; counting down does not.
		expect(start(t, 100_000, 'up').startedAt).toBe(100_000);
		expect(start(t, 100_000, 'down')).toBe(t);
	});
});

describe('the timer spectators see (Trevor, 2026-10-19)', () => {
	it('keeps a running or paused timer and its mode', () => {
		expect(
			parseSharedTimer({ durationMs: 60_000, elapsedMs: 5_000, startedAt: 9, mode: 'up' })
		).toEqual({ durationMs: 60_000, elapsedMs: 5_000, startedAt: 9, mode: 'up' });
		expect(parseSharedTimer({ durationMs: 60_000, elapsedMs: 0, mode: 'down' })).toEqual({
			durationMs: 60_000,
			elapsedMs: 0,
			mode: 'down'
		});
	});

	it('drops anything malformed', () => {
		expect(parseSharedTimer(undefined)).toBeUndefined();
		expect(parseSharedTimer({ durationMs: -1, elapsedMs: 0, mode: 'down' })).toBeUndefined();
		expect(parseSharedTimer({ durationMs: 1, elapsedMs: 0, mode: 'sideways' })).toBeUndefined();
		expect(
			parseSharedTimer({ durationMs: 1, elapsedMs: 0, startedAt: 'soon', mode: 'down' })
		).toBeUndefined();
	});
});

describe("players' day timer (Trevor, 2026-10-29: always a sun)", () => {
	it('keeps the timer, always as a sun', () => {
		expect(
			parsePublicTimer({
				durationMs: 60_000,
				elapsedMs: 0,
				startedAt: 9,
				mode: 'down',
				look: 'sun'
			})
		).toEqual({ durationMs: 60_000, elapsedMs: 0, startedAt: 9, mode: 'down', look: 'sun' });
	});

	it('shows a sun whatever look an older build sent, or none', () => {
		const sun = { durationMs: 60_000, elapsedMs: 0, mode: 'down', look: 'sun' };
		expect(parsePublicTimer({ durationMs: 60_000, elapsedMs: 0, mode: 'down' })).toEqual(sun);
		expect(
			parsePublicTimer({ durationMs: 60_000, elapsedMs: 0, mode: 'down', look: 'timer' })
		).toEqual(sun);
	});

	it('drops a malformed timer', () => {
		expect(parsePublicTimer({ durationMs: 'soon', elapsedMs: 0, mode: 'down' })).toBeUndefined();
		expect(parsePublicTimer(undefined)).toBeUndefined();
	});

	it("says how much of the day's time is left, from 1 down to 0", () => {
		const t = start(dayTimer(2), 0);
		expect(dayLeft(dayTimer(2), 99_000)).toBe(1);
		expect(dayLeft(t, 15_000)).toBe(0.75);
		expect(dayLeft(t, 60_000)).toBe(0);
		expect(dayLeft(t, 90_000)).toBe(0);
	});
});

// Trevor, 2026-11-02: seconds per living player run from 15 to 60 in steps of 5.
describe('seconds per living player', () => {
	it('offers 15 to 60 seconds in steps of 5, with 30 the default', () => {
		expect([...DAY_SECONDS_PER_ALIVE_CHOICES]).toEqual([15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
		expect(DAY_SECONDS_PER_ALIVE_MIN).toBe(15);
		expect(DAY_SECONDS_PER_ALIVE_MAX).toBe(60);
		expect(DAY_SECONDS_PER_ALIVE_CHOICES).toContain(DAY_SECONDS_PER_ALIVE);
	});

	it('takes another length at once, never ending the day', () => {
		const used = pause(start(dayTimer(8), 0), 200_000);
		// 3 minutes is less than what was used: the clock reads 3:00 all the same.
		expect(remaining(relength(used, 180_000, 200_000), 200_000)).toBe(180_000);
		const running = relength(start(dayTimer(8), 0), 300_000, 60_000);
		expect(isRunning(running)).toBe(true);
		expect(remaining(running, 70_000)).toBe(290_000);
		// A stopwatch keeps the time used; only its target moves.
		const up = relength(start(dayTimer(8), 0, 'up'), 300_000, 60_000, 'up');
		expect(shown(up, 60_000, 'up')).toBe('1:00');
		expect(up.durationMs).toBe(300_000);
	});

	it('tells players to show the time only when the Storyteller does', () => {
		const sent = { durationMs: 60_000, elapsedMs: 0, mode: 'down' };
		expect(parsePublicTimer({ ...sent, showTime: true })?.showTime).toBe(true);
		expect(parsePublicTimer({ ...sent, showTime: 'yes' })).not.toHaveProperty('showTime');
		expect(parsePublicTimer(sent)).not.toHaveProperty('showTime');
	});
});
