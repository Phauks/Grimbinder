/**
 * A game's names for its nights and days (`parts/rounds.ts`): what the board, the pane, Game
 * info, Resume and the night order call them. The game state counts nights and days from 1; a
 * game whose first night is Night 0 shows every night one lower, and its days as they are.
 */
import type { Ruleset } from './types.ts';

const filled = (name: string, number: number): string =>
	name.replaceAll('{number}', String(number));

/** Night `number` (counted from 1) in the game's words: "Night 1", "Night 0" or "Prologue". */
export function nightName(ruleset: Ruleset, number: number): string {
	const rounds = ruleset.rounds;
	if (number === 1 && rounds.firstNight) return rounds.firstNight;
	return filled(rounds.night, number - 1 + (rounds.firstNightNumber ?? 1));
}

/** Day `number` (counted from 1) in the game's words: "Day 3". */
export function dayName(ruleset: Ruleset, number: number): string {
	return filled(ruleset.rounds.day, number);
}

/** The night order's heading for the first night, or for every later night. */
export function nightOrderHeading(ruleset: Ruleset, night: 'first' | 'other'): string {
	return ruleset.rounds.nightOrder[night];
}
