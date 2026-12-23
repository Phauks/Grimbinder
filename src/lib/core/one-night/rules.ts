/**
 * One night games as data (Trevor, 2026-12-22, the plan for every game in one format): roles are
 * dealt, one night passes, the table talks and one vote ends it. One Night's roles look at and
 * swap cards (`night.cards`); Cheese Thief's wake at the hour their die shows (`night.dice`).
 * Each is a game file like any other, beside the ones played on the board (`data/ruleset/`),
 * read by the same checks (`read-night.ts`); the code names no game or role, so another game of
 * either shape is another file.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make
 * fake names").
 */
import cheeseThief from '#lib/core/data/ruleset/cheese-thief.json' with { type: 'json' };
import oneNight from '#lib/core/data/ruleset/one-night.json' with { type: 'json' };
import {
	bundledNight,
	type CardNight,
	type DiceNight,
	type NightParts,
	type NightRules
} from '#lib/core/data/ruleset/read-night.ts';

export type { NightRules };

export type RoleRule = NightParts['types'][number];

export const NIGHT_GAMES: readonly NightRules[] = [oneNight, cheeseThief].map(bundledNight);

/** A bundled game's rules; an id the app doesn't bring is a bug in the caller. */
export function nightRules(id: string): NightRules {
	const rules = NIGHT_GAMES.find((game) => game.id === id);
	if (!rules) throw new Error(`unknown one night game ${id}`);
	return rules;
}

export const isNightGame = (id: unknown): boolean => NIGHT_GAMES.some((game) => game.id === id);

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
