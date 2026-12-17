/**
 * What the rules read from a ruleset's ports (types.ts). Each function answers for whichever
 * module the ruleset names, so the rules never ask which game is being played.
 */
import type { FactionId, Ruleset, Word } from './types.ts';

/** The players a ruleset's setup deals characters to: its smallest and largest table. */
export function dealtRange(ruleset: Ruleset): { min: number; max: number } {
	return { min: ruleset.setup.min, max: ruleset.setup.max };
}

/** Counts by tag (a character type) for `players` dealt, or undefined outside the table. */
export function setupCounts(
	ruleset: Ruleset,
	players: number
): Readonly<Record<string, number>> | undefined {
	return ruleset.setup.counts[players];
}

/** Votes needed to put the first nominee of the day on the block (`block`: half, rounded up). */
export function votesToBlock(ruleset: Ruleset, alive: number): number {
	switch (ruleset.day.kind) {
		case 'block':
			return Math.ceil(alive / 2);
	}
}

/** The most players alive at which `faction` wins (`aliveAtMost`), if it wins that way. */
export function winsAtAlive(ruleset: Ruleset, faction: FactionId): number | undefined {
	for (const condition of ruleset.factions.find((f) => f.id === faction)?.win ?? []) {
		if ('aliveAtMost' in condition) return condition.aliveAtMost;
	}
	return undefined;
}

/** A character type's name in the ruleset's words; an unknown type reads as its id. */
export function typeWord(ruleset: Ruleset, type: string): Word {
	return ruleset.terms.types[type] ?? { one: type, many: type };
}
