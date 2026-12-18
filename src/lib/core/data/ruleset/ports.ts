/**
 * What the rules read from a ruleset's ports (types.ts). Each function answers for whichever
 * module the ruleset names, so the rules never ask which game is being played.
 */
import type { AlignmentId, Ruleset, Word } from './types.ts';

/** The players a ruleset's setup deals characters to: its smallest and largest table. */
export function dealtRange(ruleset: Ruleset): { min: number; max: number } {
	return { min: ruleset.setup.min, max: ruleset.setup.max };
}

/**
 * Whether players beyond the table join as extra players with characters of their own, as
 * Blood on the Clocktower's Travellers do (https://wiki.bloodontheclocktower.com/Travellers):
 * only a game with a Traveller type has them.
 */
export function joinsBeyondTable(ruleset: Ruleset): boolean {
	return ruleset.types.some((t) => t.id === 'traveller');
}

/**
 * How many players a game can start with: its table, and up to `beyond` when players past the
 * table join as Travellers (`joinsBeyondTable`).
 */
export function playerRange(ruleset: Ruleset, beyond: number): { min: number; max: number } {
	const table = dealtRange(ruleset);
	return {
		min: table.min,
		max: joinsBeyondTable(ruleset) ? Math.max(table.max, beyond) : table.max
	};
}

/** Counts by tag (a character type) for `players` dealt, or undefined outside the table. */
export function setupCounts(
	ruleset: Ruleset,
	players: number
): Readonly<Record<string, number>> | undefined {
	return ruleset.setup.counts[players];
}

/**
 * Votes needed to put the first nominee of the day on the block: half the living, rounded up
 * (`block`), or more than half of them (`majority`).
 */
export function votesToBlock(ruleset: Ruleset, alive: number): number {
	switch (ruleset.day.kind) {
		case 'block':
			return Math.ceil(alive / 2);
		case 'majority':
			return Math.floor(alive / 2) + 1;
	}
}

/** The most players alive at which `alignment` wins (`aliveAtMost`), if it wins that way. */
export function winsAtAlive(ruleset: Ruleset, alignment: AlignmentId): number | undefined {
	for (const condition of ruleset.alignments.find((a) => a.id === alignment)?.win ?? []) {
		if ('aliveAtMost' in condition) return condition.aliveAtMost;
	}
	return undefined;
}

/** Whether `alignment` wins once its living players are as many as everyone else alive. */
export function winsMatchingOthers(ruleset: Ruleset, alignment: AlignmentId): boolean {
	const rule = ruleset.alignments.find((a) => a.id === alignment);
	return rule?.win.some((condition) => 'matchesOthers' in condition) ?? false;
}

/** A character type's name in the ruleset's words; an unknown type reads as its id. */
export function typeWord(ruleset: Ruleset, type: string): Word {
	const rule = ruleset.types.find((t) => t.id === type);
	return rule ? { one: rule.one, many: rule.many } : { one: type, many: type };
}

/** The alignment a type's characters start with, if the ruleset gives it one. */
export function startingAlignment(ruleset: Ruleset, type: string): AlignmentId | undefined {
	return ruleset.types.find((t) => t.id === type)?.alignment;
}
