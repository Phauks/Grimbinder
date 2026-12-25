/**
 * Games of made-up answers as data (Trevor, 2026-12-22, the plan for every game in one format):
 * one player has the true answer to a question, the others make theirs up, and the player
 * guessing picks those out. The app brings no game of this kind (Trevor, 2026-12-23: "All games
 * are workshop items"): each is a file from the Library, read by the same checks as every game
 * (`read-bluff.ts`), and the code names no game or role.
 */
import type { BluffParts, BluffRules } from '#lib/core/data/ruleset/read-bluff.ts';

export type { BluffRules };

export type BluffRole = BluffParts['types'][number];

/** The role of the one player with the true answer. */
export const honestRole = (rules: BluffParts): BluffRole => rules.types.find((t) => !t.rest)!;
/** The role of everyone who makes an answer up. */
export const bluffingRole = (rules: BluffParts): BluffRole => rules.types.find((t) => t.rest)!;

/** How many turns each player guesses for as setup starts, at a table of this size. */
export function usualTurns({ turns }: Pick<BluffParts, 'turns'>, players: number): number {
	const { first, small } = turns;
	return small && players <= small.upTo ? small.first : first;
}
