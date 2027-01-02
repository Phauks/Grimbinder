/**
 * The pieces of the open table that have something to read on them: a die and the side that is up,
 * a counter and its number, a clock and its time. Everyone sees all of it, so it goes to every
 * device as it is.
 */
import {
	elapsed,
	pause,
	remaining,
	start,
	type DayTimer,
	type DayTimerMode
} from '../rules/day/day-timer.ts';
import type { PieceFace } from './pieces.ts';

/** A coin has two sides. */
export const DIE_SIDES = [2, 4, 6, 8, 10, 12, 20] as const;
export type DieSides = (typeof DIE_SIDES)[number];

export interface Die {
	sides: DieSides;
	/** The side that is up, counted from 0. */
	up: number;
	/** What is on each side, when that isn't its number. */
	faces?: PieceFace[];
	/** Counts its rolls, so a device knows a new one from a side someone chose. */
	rolls?: number;
	/** Its last roll was a Big one, up close (dice-3d/big-roll.ts). */
	big?: true;
}

export interface TableClock extends DayTimer {
	/** The time of day, a stopwatch or a countdown. */
	mode: 'time' | DayTimerMode;
}

/** What one piece of these has: at most one of them, by its shape. */
export interface LiveParts {
	die?: Die;
	counter?: number;
	clock?: TableClock;
}

/** How long a die rolls at most, before its side can be read. */
export const ROLL_MS = 2_300;
export const MAX_COUNT = 999_999;
/** A clock shows at most this, 99:59:59 there. */
export const MAX_CLOCK_SECONDS = 359_999;

export const NEW_CLOCK: Readonly<TableClock> = { mode: 'time', durationMs: 0, elapsedMs: 0 };

/** What is on the side that is up. */
export const upFace = ({ faces, up }: Die): PieceFace => faces?.[up] ?? {};
/** In words: what it is called, else its number. */
export const upWords = (die: Die, up = die.up): string => die.faces?.[up]?.words ?? String(up + 1);

/** Any side, each as likely as the others. */
export function rolled(die: Die, random: () => number, big = false): Die {
	const next: Die = { ...die, up: Math.floor(random() * die.sides), rolls: (die.rolls ?? 0) + 1 };
	delete next.big;
	return big ? { ...next, big } : next;
}

export const counted = (value: number): number =>
	Math.min(Math.max(Math.round(value), -MAX_COUNT), MAX_COUNT);

/** What is done to a clock: another mode, which starts afresh and stopped, or started or paused. */
export type ClockStep =
	{ to: 'time' } | { to: 'up' } | { to: 'down'; seconds: number } | { to: 'go' } | { to: 'pause' };

/** The clock after that; the same one where it changes nothing. */
export function steppedClock(clock: TableClock, step: ClockStep, now: number): TableClock {
	const { mode } = clock;
	switch (step.to) {
		case 'time':
			return mode === 'time' ? clock : NEW_CLOCK;
		case 'up':
			return { mode: 'up', durationMs: 0, elapsedMs: 0 };
		case 'down': {
			const seconds = Math.min(Math.max(step.seconds, 0), MAX_CLOCK_SECONDS);
			return { mode: 'down', durationMs: seconds * 1000, elapsedMs: 0 };
		}
		case 'go': {
			if (mode === 'time') return clock;
			const timer = start(clock, now, mode);
			return timer === clock ? clock : { ...timer, mode };
		}
		case 'pause': {
			const timer = pause(clock, now);
			return timer === clock ? clock : { ...timer, mode };
		}
	}
}

/** Its seconds as a script reads them: 0 for the time of day. */
export function clockSeconds(clock: TableClock, now: number): number {
	if (clock.mode === 'time') return 0;
	return clock.mode === 'down'
		? Math.ceil(remaining(clock, now) / 1000)
		: Math.floor(elapsed(clock, now) / 1000);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const whole = (value: unknown, low: number, high: number): number | undefined =>
	Number.isInteger(value) && (value as number) >= low && (value as number) <= high
		? (value as number)
		: undefined;

/** Those of a piece of this shape in this JSON, checked; none when it lacks what it has to have. */
export function readLiveParts(
	shape: string,
	raw: Record<string, unknown>,
	readFace: (raw: unknown) => PieceFace
): LiveParts | undefined {
	if (shape === 'die') {
		const die = isObject(raw.die) ? raw.die : {};
		const sides = DIE_SIDES.find((n) => n === die.sides);
		const up = sides && whole(die.up, 0, sides - 1);
		if (!sides || up === undefined) return undefined;
		const faces = Array.isArray(die.faces) && die.faces.length === sides && die.faces.map(readFace);
		const rolls = whole(die.rolls, 1, Number.MAX_SAFE_INTEGER);
		return { die: { sides, up, ...(faces ? { faces } : {}), ...(rolls ? { rolls } : {}) } };
	}
	if (shape === 'counter') {
		const counter = whole(raw.counter, -MAX_COUNT, MAX_COUNT);
		return counter === undefined ? undefined : { counter };
	}
	if (shape === 'clock') {
		const clock = isObject(raw.clock) ? raw.clock : {};
		const mode = (['time', 'up', 'down'] as const).find((name) => name === clock.mode);
		const most = Number.MAX_SAFE_INTEGER;
		const durationMs = whole(clock.durationMs, 0, MAX_CLOCK_SECONDS * 1000);
		const elapsedMs = whole(clock.elapsedMs, 0, most);
		const startedAt = whole(clock.startedAt, 0, most);
		if (!mode || durationMs === undefined || elapsedMs === undefined) return undefined;
		return {
			clock: { mode, durationMs, elapsedMs, ...(startedAt === undefined ? {} : { startedAt }) }
		};
	}
	return {};
}
