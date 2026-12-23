/**
 * Secret word games of questions as data (Trevor, 2026-12-22, the plan for every game in one
 * format): one player, known to all, knows the word and answers the table's questions on a clock,
 * others know it in secret, and what follows is a search for one of them. Each is a game file
 * like any other (`data/ruleset/`), read by the same checks (`read-ask.ts`); the code names no
 * game or role, so another game of this shape is another file.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make
 * fake names"). Both clocks setup starts with are the games' own; the host may set any length.
 */
import insider from '#lib/core/data/ruleset/insider.json' with { type: 'json' };
import werewords from '#lib/core/data/ruleset/werewords.json' with { type: 'json' };
import { bundledAsk, type AskParts, type AskRules } from '#lib/core/data/ruleset/read-ask.ts';

export { dealtOf, type AskSearch } from '#lib/core/data/ruleset/read-ask.ts';
export type { AskRules };

export type AskRole = AskParts['types'][number];

export const ASK_GAMES: readonly AskRules[] = [insider, werewords].map(bundledAsk);

/** A bundled game's rules; an id the app doesn't bring is a bug in the caller. */
export function askRules(id: string): AskRules {
	const rules = ASK_GAMES.find((game) => game.id === id);
	if (!rules) throw new Error(`unknown game of questions ${id}`);
	return rules;
}

export const isAskGame = (id: string): boolean => ASK_GAMES.some((game) => game.id === id);

export function askRole(rules: AskParts, id: string): AskRole {
	const role = rules.types.find((t) => t.id === id);
	if (!role) throw new Error(`no role ${id}`);
	return role;
}

/** The role most of the table has, who don't know the word. */
export const askRest = (rules: AskParts): AskRole => rules.types.find((t) => t.rest)!;
