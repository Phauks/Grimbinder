/**
 * Secret word games as data (Trevor, 2026-12-22, the plan for every game in one format): most of
 * the table shares a word, someone doesn't know it, everyone gives a clue in turn, and the table
 * votes. The app brings no game of this kind (Trevor, 2026-12-23: "All games are workshop
 * items"): each is a file from the Library, read by the same checks as every game
 * (`read-word.ts`), and the code names no game or role. A word grid is The Chameleon's way to play
 * (https://bigpotato.com/blog/how-to-play-the-chameleon-instructions), as an option.
 */
import type { WordParts, WordRules } from '#lib/core/data/ruleset/read-word.ts';

export type { WordRules };

export type WordRole = WordParts['types'][number];

export function roleOf(rules: WordParts, id: string): WordRole {
	const role = rules.types.find((t) => t.id === id);
	if (!role) throw new Error(`no role ${id}`);
	return role;
}

/** The role most of the table has, who know the word. */
export const restOf = (rules: WordParts): WordRole => rules.types.find((t) => t.rest)!;

/** The roles that don't know it, the one their side is named for first. */
export const oddRoles = (rules: WordParts): WordRole[] => rules.types.filter((t) => !t.rest);

/** A role in a sentence: “the Imposter”, “an Operator”. */
export const called = (role: WordRole): string => role.called ?? role.one;

/** How many times round the table the host may choose before a vote. */
export const roundChoices = (rules: WordParts): number[] =>
	Array.from({ length: rules.clues.rounds?.most ?? 1 }, (_, i) => i + 1);

/** How many of a role the host may deal: always one without a `count`. */
export const countChoices = ({ count = { least: 1, most: 1, first: 1 } }: WordRole): number[] =>
	Array.from({ length: count.most - count.least + 1 }, (_, i) => count.least + i);
