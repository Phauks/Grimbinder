/**
 * The day's discussion timer (Trevor, 2026-10-17: "usually 30 seconds per living
 * character"). The Storyteller starts it by hand; the app does not track day and night.
 * Pure state: callers pass the clock (`now`, in ms) so the countdown survives a slow tick or
 * a tab in the background.
 */

/** Trevor's rule of thumb: 30 seconds of discussion per living player, the default. */
export const DAY_SECONDS_PER_ALIVE = 30;
/**
 * The setting's range (Trevor, 2026-10-19: "amount of time ... based upon player count";
 * 2026-11-02: 15 to 60 seconds in steps of 5). A saved time outside it falls back to 30.
 */
export const DAY_SECONDS_PER_ALIVE_MIN = 15;
export const DAY_SECONDS_PER_ALIVE_MAX = 60;
/** The times its drop-down offers (Trevor, 2026-10-30: a drop-down, not a typed number). */
export const DAY_SECONDS_PER_ALIVE_CHOICES = [15, 20, 25, 30, 35, 40, 45, 50, 55, 60] as const;
/** The fixed lengths, in minutes, the same drop-down offers in place of a time per player. */
export const DAY_TIMER_MINUTES_CHOICES = [3, 5, 8, 10, 15] as const;
/** A saved fixed length, or 0 (a time per living player) for anything the drop-down lacks. */
export const timerMinutesOf = (raw: unknown): number =>
	DAY_TIMER_MINUTES_CHOICES.find((minutes) => minutes === raw) ?? 0;
/**
 * Counting down shows the time left and stops at 0:00; counting up shows the time used
 * from 0:00 and keeps going past the target (Trevor, 2026-10-17: "count up or down").
 */
const DAY_TIMER_MODES = ['down', 'up'] as const;
export type DayTimerMode = (typeof DAY_TIMER_MODES)[number];

/** What one tap on "more" or "less" changes, and the shortest timer. */
const DAY_TIMER_STEP_MS = 30_000;

export interface DayTimer {
	/** The full length, which Reset returns to. */
	durationMs: number;
	/** Time used before the current run. */
	elapsedMs: number;
	/** When the current run started; unset while paused or not started. */
	startedAt?: number;
}

/**
 * A new timer: by default 30 seconds per living player (at least one step), or `minutes`
 * however many live (a tester found a time per player too rigid; Trevor, 2026-12-22).
 */
export function dayTimer(
	alive: number,
	secondsPerAlive = DAY_SECONDS_PER_ALIVE,
	minutes = 0
): DayTimer {
	return {
		durationMs: minutes
			? minutes * 60_000
			: Math.max(DAY_TIMER_STEP_MS, alive * secondsPerAlive * 1000),
		elapsedMs: 0
	};
}

export const isRunning = (t: DayTimer): boolean => t.startedAt !== undefined;

/** Time used so far. */
export function elapsed(t: DayTimer, now: number): number {
	return t.elapsedMs + (t.startedAt === undefined ? 0 : Math.max(0, now - t.startedAt));
}

/** Time left, never below 0. */
export function remaining(t: DayTimer, now: number): number {
	return Math.max(0, t.durationMs - elapsed(t, now));
}

/** Untouched: never started and its length not changed by hand. */
export const isFresh = (t: DayTimer): boolean => t.elapsedMs === 0 && !isRunning(t);

/** Starts or resumes; counting down, not once time is up. */
export function start(t: DayTimer, now: number, mode: DayTimerMode = 'down'): DayTimer {
	if (isRunning(t) || (mode === 'down' && remaining(t, now) === 0)) return t;
	return { ...t, startedAt: now };
}

export function pause(t: DayTimer, now: number): DayTimer {
	if (!isRunning(t)) return t;
	return { durationMs: t.durationMs, elapsedMs: elapsed(t, now) };
}

/** Back to the full length, stopped. */
export function reset(t: DayTimer): DayTimer {
	return { durationMs: t.durationMs, elapsedMs: 0 };
}

/**
 * Changes the time shown by whole steps, before or while it runs (Trevor, 2026-10-23: "+/-
 * should add subtract in countdown and timer both"). Counting down it lengthens or shortens
 * the timer, down to 0:00 but never below the time already used (so it can end now, not in the
 * past; Trevor, 2026-11-15: taking it down to 0 ends the day's time). Time added once it is over
 * is all still to come, however long ago it ended (a phone asleep past 0:00). Counting up it adds to or
 * takes from the time used, never below 0:00.
 */
export function adjust(
	t: DayTimer,
	steps: number,
	now: number,
	mode: DayTimerMode = 'down'
): DayTimer {
	const used = elapsed(t, now);
	if (mode === 'up') {
		const elapsedMs = Math.max(0, used + steps * DAY_TIMER_STEP_MS);
		return isRunning(t) ? { ...t, elapsedMs, startedAt: now } : { ...t, elapsedMs };
	}
	if (steps > 0 && used > t.durationMs) {
		const over = adjust({ durationMs: t.durationMs, elapsedMs: t.durationMs }, steps, now);
		return isRunning(t) ? { ...over, startedAt: now } : over;
	}
	const durationMs = Math.max(used, t.durationMs + steps * DAY_TIMER_STEP_MS);
	return { ...t, durationMs };
}

/**
 * Another length for today (Trevor picked the timer's Length row, 2026-12-23). Counting down the
 * clock then reads the length chosen, still running if it was, so a choice never ends the day.
 * Counting up only the target moves: the time used is kept.
 */
export function relength(
	t: DayTimer,
	durationMs: number,
	now: number,
	mode: DayTimerMode = 'down'
): DayTimer {
	if (mode === 'up') return { ...t, durationMs };
	return { durationMs, elapsedMs: 0, ...(isRunning(t) ? { startedAt: now } : {}) };
}

/** The target has been reached. */
export function isOver(t: DayTimer, now: number): boolean {
	return elapsed(t, now) >= t.durationMs;
}

/** What the clock shows: time left counting down, time used counting up. */
export function shown(t: DayTimer, now: number, mode: DayTimerMode): string {
	return mode === 'down' ? formatClock(remaining(t, now)) : formatClock(elapsed(t, now), 'down');
}

/**
 * "m:ss". Time left rounds up, so it reads 0:00 only when time is up; time used rounds
 * down, like a stopwatch.
 */
export function formatClock(ms: number, round: 'up' | 'down' = 'up'): string {
	const total = round === 'up' ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
	const minutes = Math.floor(total / 60);
	const seconds = total % 60;
	return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * The Storyteller's timer as spectators get it (Trevor, 2026-10-19: "it should sync to the
 * storyteller timer"). `startedAt` is the Storyteller's clock, so a viewer who joins mid-run
 * still shows the right time, off only by how far apart the two devices' clocks are.
 */
export interface SharedDayTimer extends DayTimer {
	mode: DayTimerMode;
	/** A slow game's day or night on the room's clock, in hours (core/sync/slow-stage.ts). */
	slow?: true;
}

/** A shared timer from the room, or undefined when it is missing or malformed. */
export function parseSharedTimer(value: unknown): SharedDayTimer | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { durationMs, elapsedMs, startedAt, mode, slow } = value as Record<string, unknown>;
	const time = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
	if (!time(durationMs) || !time(elapsedMs)) return undefined;
	if (startedAt !== undefined && !time(startedAt)) return undefined;
	if (!DAY_TIMER_MODES.includes(mode as DayTimerMode)) return undefined;
	return {
		durationMs,
		elapsedMs,
		...(startedAt === undefined ? {} : { startedAt }),
		mode: mode as DayTimerMode,
		...(slow === true ? { slow } : {})
	};
}

/**
 * The Storyteller's timer as players' phones get it. Phones always show it as a sun that
 * crosses the sky as the day's time runs out (Trevor, 2026-10-29: "day timer on players
 * phone is always sun"). `look` is still sent because phones on older builds drop a timer
 * without one.
 */
export interface PublicDayTimer extends SharedDayTimer {
	look: 'sun';
	/** The time shows beside the sun, by the Storyteller's switch (Trevor, 2026-12-23); else not. */
	showTime?: true;
}

/**
 * A players' timer from the room, or undefined when it is missing or malformed. Always a sun,
 * whatever look an older Storyteller build sent.
 */
export function parsePublicTimer(value: unknown): PublicDayTimer | undefined {
	const timer = parseSharedTimer(value);
	if (!timer) return undefined;
	const showTime = (value as { showTime?: unknown }).showTime === true;
	return { ...timer, look: 'sun', ...(showTime ? { showTime } : {}) };
}

/** The share of the day's time still to come: 1 before it starts, 0 at the target or past it. */
export function dayLeft(t: DayTimer, now: number): number {
	if (t.durationMs <= 0) return 0;
	return Math.min(1, Math.max(0, 1 - elapsed(t, now) / t.durationMs));
}
