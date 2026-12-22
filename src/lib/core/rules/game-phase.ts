import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { hasNights, startsWithDay } from '#lib/core/data/ruleset/round-names.ts';

/**
 * Where a game is up to: Setup, a night or a day, numbered as the day view numbers its days
 * (Trevor, 2026-10-24: the board, Game info, Resume and the day view must agree). `days` (the
 * days begun, `game.pastDays.length`) is today's number. Day N follows Night N, or, in a game
 * whose rounds open with a day (`dayFirst`, Mafia's way), Night N follows Day N.
 * Pure: callers say whether the game has begun and whether a night is under way, which only
 * the device knows.
 */
export type GamePhase = { kind: 'setup' } | PlayedPhase;

/** A night or a day, by number. */
export interface PlayedPhase {
	kind: 'night' | 'day';
	number: number;
}

export function gamePhase(
	days: number,
	{
		begun,
		nightUnderway,
		dayFirst = false
	}: { begun: boolean; nightUnderway: boolean; dayFirst?: boolean }
): GamePhase {
	if (nightUnderway) return { kind: 'night', number: nightNumber(days, dayFirst) };
	if (days === 0) return begun && !dayFirst ? { kind: 'night', number: 1 } : { kind: 'setup' };
	return { kind: 'day', number: days };
}

/**
 * The number of the night after `days` days begun: the next one, or, where rounds open with a
 * day, the one that shares today's number (Day 1, then Night 1).
 */
export function nightNumber(days: number, dayFirst: boolean): number {
	return dayFirst ? days : days + 1;
}

/** Whether the night after `days` days begun is the game's first night. */
export function isFirstNight(days: number, dayFirst: boolean): boolean {
	return nightNumber(days, dayFirst) <= 1;
}

/** The days begun while `phase` is under way: `gamePhase` the other way round. */
export function phaseDays(phase: PlayedPhase, dayFirst: boolean): number {
	return phase.kind === 'night' && !dayFirst ? phase.number - 1 : phase.number;
}

/** The night or day after `phase`. */
export function phaseAfter({ kind, number }: PlayedPhase, dayFirst: boolean): PlayedPhase {
	const closes = kind === (dayFirst ? 'night' : 'day');
	return { kind: kind === 'day' ? 'night' : 'day', number: closes ? number + 1 : number };
}

/** The night or day before `phase`, or none before the game's first. */
export function phaseBefore(
	{ kind, number }: PlayedPhase,
	dayFirst: boolean
): PlayedPhase | undefined {
	const opens = kind === (dayFirst ? 'day' : 'night');
	if (opens && number <= 1) return undefined;
	return { kind: kind === 'day' ? 'night' : 'day', number: opens ? number - 1 : number };
}

/** Whether `game`'s rounds open with a day (its game file's `rounds`). */
export function opensWithDay(game: { script: Parameters<typeof rulesetOf>[0] }): boolean {
	return startsWithDay(rulesetOf(game.script));
}

/** Whether `game`'s rounds have a night (its game file's `rounds`). */
export function playsNights(game: { script: Parameters<typeof rulesetOf>[0] }): boolean {
	return hasNights(rulesetOf(game.script));
}

/** The number of `game`'s next night (or the one under way, during a night). */
export function gameNightNumber(game: {
	pastDays: readonly unknown[];
	script: Parameters<typeof rulesetOf>[0];
}): number {
	return nightNumber(game.pastDays.length, opensWithDay(game));
}

/**
 * Where the game is up to, as players' phones show it (Trevor, 2026-10-26: "During Town
 * Phase, it says Town, during night it says night, and during day ... that general time").
 * A day is Town from the Storyteller's Back to town call until the day ends.
 */
export type PlayersPhase = { kind: 'setup' } | { kind: 'night' | 'day' | 'town'; number: number };

const PLAYERS_PHASES = ['setup', 'night', 'day', 'town'] as const;

/**
 * What players' phones show beside Setup, as the Storyteller chooses (Trevor, 2026-10-28):
 * a candle for each seat, the town at dusk, or the dusk sky.
 */
export const SETUP_LOOKS = ['candles', 'town', 'dusk'] as const;
export type SetupLook = (typeof SETUP_LOOKS)[number];

/** A Setup look from the room, or nothing when it isn't one. */
export function parseSetupLook(value: unknown): SetupLook | undefined {
	return SETUP_LOOKS.includes(value as SetupLook) ? (value as SetupLook) : undefined;
}

/** A players' phase from the room, or nothing when it isn't one. */
export function parsePlayersPhase(value: unknown): PlayersPhase | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { kind, number } = value as { kind?: unknown; number?: unknown };
	if (!PLAYERS_PHASES.includes(kind as PlayersPhase['kind'])) return undefined;
	if (kind === 'setup') return { kind };
	if (typeof number !== 'number' || !Number.isInteger(number) || number < 1) return undefined;
	return { kind: kind as 'night' | 'day' | 'town', number };
}
