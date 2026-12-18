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

/** One alignment's win, as the game file gives it: it wins when all of these hold. */
export interface AlignmentWin {
	alignment: AlignmentId;
	/** Every player whose character has one of these types is dead (`eliminatedTag`). */
	eliminated: string[];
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
	return ruleset.alignments
		.filter((a) => a.win.length > 0)
		.map((a) => {
			const win: AlignmentWin = { alignment: a.id, eliminated: [] };
			for (const condition of a.win) {
				if ('eliminatedTag' in condition) win.eliminated.push(condition.eliminatedTag);
				else if ('aliveAtMost' in condition) win.aliveAtMost = condition.aliveAtMost;
				else win.matchesOthers = true;
			}
			return win;
		});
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
