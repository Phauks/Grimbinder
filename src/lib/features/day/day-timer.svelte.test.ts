import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { liveDayTimer } from './day-timer.svelte.ts';
import { keepTown, keptTimer, keptTown } from './timer-store.ts';

// The day being played outlives a reload, an app update or a phone closing the app (2026-12-23).

type Live = typeof liveDayTimer;
/** The app opened afresh: a new timer that reads what the last one kept. */
const opened = (): Live => new (liveDayTimer.constructor as new () => Live)();
const open: Live[] = [];
const app = (day = 'game:1', alive = 8): Live => {
	const timer = opened();
	open.push(timer);
	timer.newDay(day, alive);
	timer.follow(alive);
	return timer;
};

beforeEach(() => {
	localStorage.clear();
	vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
	for (const timer of open.splice(0)) timer.reset(8);
	vi.useRealTimers();
	localStorage.clear();
});

describe('the day timer over a reload', () => {
	it('goes on running, the time while the app was closed counted', () => {
		const before = app();
		expect(before.clock).toBe('4:00');
		before.toggle();
		vi.advanceTimersByTime(60_000);
		const after = app();
		expect(after.running).toBe(true);
		expect(after.clock).toBe('3:00');
		vi.advanceTimersByTime(10_000);
		expect(after.clock).toBe('2:50');
	});

	it('keeps a paused timer and a length changed by hand', () => {
		const before = app();
		before.adjust(1);
		expect(app().clock).toBe('4:30');
		before.toggle();
		vi.advanceTimersByTime(30_000);
		before.toggle();
		vi.advanceTimersByTime(60_000);
		const after = app();
		expect(after.running).toBe(false);
		expect(after.clock).toBe('4:00');
	});

	it('takes a new length at once while running, and keeps it over a reload', () => {
		const before = app();
		before.toggle();
		vi.advanceTimersByTime(60_000);
		before.relength(6);
		expect(before.running).toBe(true);
		expect(before.clock).toBe('3:00');
		vi.advanceTimersByTime(10_000);
		expect(app().clock).toBe('2:50');
	});

	it('shows time that ran out meanwhile as up, and calls nobody', () => {
		app().toggle();
		vi.setSystemTime(Date.now() + 600_000);
		const after = opened();
		open.push(after);
		const timeUp = vi.fn();
		after.onTimeUp(timeUp);
		after.newDay('game:1', 8);
		vi.advanceTimersByTime(1_000);
		expect([after.clock, after.done, after.running]).toEqual(['0:00', true, false]);
		expect(timeUp).not.toHaveBeenCalled();
		// The time added then is all still to come.
		after.adjust(1);
		expect(after.clock).toBe('0:30');
	});

	it('starts afresh on another day, after Reset, and in another sitting', () => {
		app().toggle();
		expect(app('game:2').clock).toBe('4:00');
		expect(app('game:2').running).toBe(false);
		app().reset(8);
		expect(app().running).toBe(false);
		app().toggle();
		vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000);
		expect(app().clock).toBe('4:00');
	});

	it('reads nothing from a damaged record', () => {
		localStorage.setItem('grim-games:day-timer:v1', '{"day":"game:1","at":1,"timer":{}}');
		expect(keptTimer('game:1', 2)).toBeUndefined();
	});
});

describe('Reset', () => {
	it('is there once the length is changed by hand, before the timer starts', () => {
		const timer = app();
		expect(timer.untouched).toBe(true);
		timer.adjust(1);
		expect([timer.fresh, timer.untouched]).toEqual([true, false]);
		timer.reset(8);
		expect(timer.untouched).toBe(true);
	});
});

it('keeps the day called Back to town', () => {
	expect(keptTown()).toBeUndefined();
	keepTown({ gameId: 'game', number: 2 });
	expect(keptTown()).toEqual({ gameId: 'game', number: 2 });
});
