/**
 * What the rules read from a ruleset's ports (types.ts). Each function answers for whichever
 * module the ruleset names, so the rules never ask which game is being played.
 */
import type { AlignmentId, Ruleset, Word } from './types.ts';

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

/** One alignment's win, as the game file gives it, for the alignment's id. */
export interface AlignmentWin {
	alignment: AlignmentId;
	/** Every player whose character has this type is dead (`eliminatedTag`). */
	eliminated?: string;
	/** No more than this many players live (`aliveAtMost`). */
	aliveAtMost?: number;
	/** Its living players are at least as many as everyone else alive (`matchesOthers`). */
	matchesOthers?: true;
}

/**
 * Each alignment's win conditions, read from the game file, so the rules never assume which
 * side wins how: in Blood on the Clocktower good wins when the Demon type is gone and evil at
 * two alive; in Werewolf the wolves win once they match the villagers.
 */
export function alignmentWins(ruleset: Ruleset): AlignmentWin[] {
	return ruleset.alignments.flatMap((a) =>
		a.win.map((condition): AlignmentWin => {
			if ('eliminatedTag' in condition)
				return { alignment: a.id, eliminated: condition.eliminatedTag };
			if ('aliveAtMost' in condition)
				return { alignment: a.id, aliveAtMost: condition.aliveAtMost };
			return { alignment: a.id, matchesOthers: true };
		})
	);
}

/** Whether some alignment learns its own players at the start (`informed`). */
export function teamLearnsItself(ruleset: Ruleset): boolean {
	return ruleset.alignments.some((a) => a.informed);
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

/** The type whose group shows a type's characters: its own, or the one it is `shownWith`. */
export function shownTypeOf<T extends string>(ruleset: Ruleset, type: T): T {
	return (ruleset.types.find((t) => t.id === type)?.shownWith as T | undefined) ?? type;
}

/**
 * The groups the app shows, in the game's order: each type not shown with another, with every
 * type its group holds (Ultimate Werewolf's Werewolves hold the Werewolf team's other roles).
 */
export function shownGroups(ruleset: Ruleset): { type: string; members: string[] }[] {
	return ruleset.types
		.filter((t) => !t.shownWith)
		.map((t) => ({
			type: t.id,
			members: ruleset.types.filter((u) => u.id === t.id || u.shownWith === t.id).map((u) => u.id)
		}));
}
