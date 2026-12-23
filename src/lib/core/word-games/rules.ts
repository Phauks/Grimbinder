/**
 * Secret word games as data (Trevor, 2026-12-22, the plan for every game in one format): most of
 * the table shares a word, someone doesn't know it, everyone gives a clue in turn, and the table
 * votes. Each is a game file like any other, beside the ones played on the board
 * (`data/ruleset/`), read by the same checks (`read-word.ts`); the code names no game or role,
 * so another game of this shape is another file.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make
 * fake names"). Imposter's points are the app's own. Its word grid is The Chameleon's way to
 * play (https://bigpotato.com/blog/how-to-play-the-chameleon-instructions), as an option.
 */
import fakeArtist from '#lib/core/data/ruleset/fake-artist.json' with { type: 'json' };
import imposter from '#lib/core/data/ruleset/imposter.json' with { type: 'json' };
import undercover from '#lib/core/data/ruleset/undercover.json' with { type: 'json' };
import { bundledWord, type WordParts, type WordRules } from '#lib/core/data/ruleset/read-word.ts';

export type { WordRules };

export type WordRole = WordParts['types'][number];

export const WORD_GAMES: readonly WordRules[] = [imposter, undercover, fakeArtist].map(bundledWord);

/** A bundled game's rules; an id the app doesn't bring is a bug in the caller. */
export function wordRules(id: string): WordRules {
	const rules = WORD_GAMES.find((game) => game.id === id);
	if (!rules) throw new Error(`unknown secret word game ${id}`);
	return rules;
}

export const isWordGame = (id: string): boolean => WORD_GAMES.some((game) => game.id === id);

export function roleOf(rules: WordParts, id: string): WordRole {
	const role = rules.types.find((t) => t.id === id);
	if (!role) throw new Error(`no role ${id}`);
	return role;
}

/** The role most of the table has, who know the word. */
export const restOf = (rules: WordParts): WordRole => rules.types.find((t) => t.rest)!;

/** The roles that don't know it, the one their side is named for first. */
export const oddRoles = (rules: WordParts): WordRole[] => rules.types.filter((t) => !t.rest);

/** A role in a sentence: “the Imposter”, “a Civilian”, “Mr. White”. */
export const called = (role: WordRole): string => role.called ?? role.one;

/** How many times round the table the host may choose before a vote. */
export const roundChoices = (rules: WordParts): number[] =>
	Array.from({ length: rules.clues.rounds?.most ?? 1 }, (_, i) => i + 1);

/** How many of a role the host may deal: always one without a `count`. */
export const countChoices = ({ count = { least: 1, most: 1, first: 1 } }: WordRole): number[] =>
	Array.from({ length: count.most - count.least + 1 }, (_, i) => count.least + i);
