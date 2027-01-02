import type { PhaseRuns } from './parts/rounds.ts';
import type { Ruleset } from './types.ts';

/**
 * A game's names for its phases (`parts/rounds.ts`): what the board, the pane, Game info, Resume
 * and the night order call them. The game state counts nights and days from 1; a phase whose
 * first one is numbered 0 shows every one of them one lower.
 */

const filled = (name: string, number: number): string =>
	name.replaceAll('{number}', String(number));

/** The game's phase that runs as `runs`, or Blood on the Clocktower's words for it. */
function phaseOf(ruleset: Ruleset, runs: PhaseRuns) {
	return (
		ruleset.rounds.phases.find((p) => p.runs === runs) ?? {
			runs,
			name: runs === 'night' ? 'Night {number}' : 'Day {number}'
		}
	);
}

/** The phase run as `runs` in round `number` (counted from 1), in the game's words. */
export function phaseName(ruleset: Ruleset, runs: PhaseRuns, number: number): string {
	const phase = phaseOf(ruleset, runs);
	if (number === 1 && phase.first) return phase.first;
	return filled(phase.name, number - 1 + (phase.firstNumber ?? 1));
}

/** Night `number` (counted from 1) in the game's words: "Night 1", "Night 0" or "Prologue". */
export function nightName(ruleset: Ruleset, number: number): string {
	return phaseName(ruleset, 'night', number);
}

/** Day `number` (counted from 1) in the game's words: "Day 3". */
export function dayName(ruleset: Ruleset, number: number): string {
	return phaseName(ruleset, 'day', number);
}

/** The night order's heading for the first night, or for every later night. */
export function nightOrderHeading(ruleset: Ruleset, night: 'first' | 'other'): string {
	return ruleset.rounds.nightOrder[night];
}

/**
 * What the game calls every phase run as `runs`, without its number ("Night", "Round"): a
 * pane's tab, or a heading over all of them.
 */
export function phaseTitle(ruleset: Ruleset, runs: PhaseRuns): string {
	return withoutNumber(phaseOf(ruleset, runs).name);
}

/** A phase's name without its number: "Night {number}" is "Night". */
export function withoutNumber(name: string): string {
	return name.replace('{number}', '').replace(/\s+/g, ' ').trim();
}

/** Whether the game's rounds have a night (Dry County's kind of round has none). */
export function hasNights(ruleset: Pick<Ruleset, 'rounds'>): boolean {
	return ruleset.rounds.phases.some((p) => p.runs === 'night');
}

/** Whether the game's rounds open with a day, so Start game begins Day 1 (Mafia's way). */
export function startsWithDay(ruleset: Ruleset): boolean {
	return ruleset.rounds.phases[0]?.runs === 'day';
}
