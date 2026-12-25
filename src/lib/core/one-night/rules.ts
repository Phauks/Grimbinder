/**
 * One night games as data (Trevor, 2026-12-22, the plan for every game in one format): roles are
 * dealt, one night passes, the table talks and one vote ends it. The roles look at and swap cards
 * (`night.cards`), or wake at the hour their die shows (`night.dice`). The app brings no game of
 * this kind (Trevor, 2026-12-23: "All games are workshop items"): each is a file from the
 * Library, read by the same checks as every game (`read-night.ts`), and the code names no game or
 * role.
 */
import type {
	CardNight,
	DiceNight,
	NightParts,
	NightRules
} from '#lib/core/data/ruleset/read-night.ts';

export type { NightRules };

export type RoleRule = NightParts['types'][number];

export function roleOf(rules: Pick<NightParts, 'types'>, id: string): RoleRule {
	const role = rules.types.find((t) => t.id === id);
	if (!role) throw new Error(`no role ${id}`);
	return role;
}

export const teamOf = (rules: NightParts, role: string): string => roleOf(rules, role).alignment;

/** The night of a game played with cards. */
export function cardsOf(rules: NightParts): CardNight {
	if (!rules.night.cards) throw new Error('not a game of cards');
	return rules.night.cards;
}

/** The night of a game played with dice. */
export function diceOf(rules: NightParts): DiceNight {
	if (!rules.night.dice) throw new Error('not a game of dice');
	return rules.night.dice;
}
