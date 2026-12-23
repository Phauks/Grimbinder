/**
 * Games of made-up answers as data (Trevor, 2026-12-22, the plan for every game in one format):
 * one player has the true answer to a question, the others make theirs up, and the player
 * guessing picks those out. Each is a game file like any other (`data/ruleset/`), read by the
 * same checks (`read-bluff.ts`); the code names no game or role, so another game of this shape is
 * another file.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make fake
 * names").
 */
import {
	bundledBluff,
	type BluffParts,
	type BluffRules
} from '#lib/core/data/ruleset/read-bluff.ts';
import soundsFishy from '#lib/core/data/ruleset/sounds-fishy.json' with { type: 'json' };

export type { BluffRules };

export type BluffRole = BluffParts['types'][number];

export const BLUFF_GAMES: readonly BluffRules[] = [soundsFishy].map(bundledBluff);

/** A bundled game's rules; an id the app doesn't bring is a bug in the caller. */
export function bluffRules(id: string): BluffRules {
	const rules = BLUFF_GAMES.find((game) => game.id === id);
	if (!rules) throw new Error(`unknown game of made-up answers ${id}`);
	return rules;
}

export const isBluffGame = (id: string): boolean => BLUFF_GAMES.some((game) => game.id === id);

/** The role of the one player with the true answer. */
export const honestRole = (rules: BluffParts): BluffRole => rules.types.find((t) => !t.rest)!;
/** The role of everyone who makes an answer up. */
export const bluffingRole = (rules: BluffParts): BluffRole => rules.types.find((t) => t.rest)!;

/** How many turns each player guesses for as setup starts, at a table of this size. */
export function usualTurns({ turns }: Pick<BluffParts, 'turns'>, players: number): number {
	const { first, small } = turns;
	return small && players <= small.upTo ? small.first : first;
}
