/**
 * Secret word games of questions as data (Trevor, 2026-12-22, the plan for every game in one
 * format): one player, known to all, knows the word and answers the table's questions on a clock,
 * others know it in secret, and what follows is a search for one of them. The app brings no game
 * of this kind (Trevor, 2026-12-23: "All games are workshop items"): each is a file from the
 * Library, read by the same checks as every game (`read-ask.ts`), and the code names no game or
 * role.
 */
import type { AskParts, AskRules } from '#lib/core/data/ruleset/read-ask.ts';

export { dealtOf, type AskSearch } from '#lib/core/data/ruleset/read-ask.ts';
export type { AskRules };

export type AskRole = AskParts['types'][number];

export function askRole(rules: AskParts, id: string): AskRole {
	const role = rules.types.find((t) => t.id === id);
	if (!role) throw new Error(`no role ${id}`);
	return role;
}

/** The role most of the table has, who don't know the word. */
export const askRest = (rules: AskParts): AskRole => rules.types.find((t) => t.rest)!;
