/**
 * Every ruleset the app plays, and which one a script plays. A script names its game in its
 * `_meta` (`ruleset`, an app extension); one that names none is Blood on the Clocktower.
 */
import { BOTC } from './botc.ts';
import { MAFIA } from './mafia.ts';
import type { Ruleset } from './types.ts';
import { WEREWOLF } from './werewolf.ts';

const RULESETS: Readonly<Record<string, Ruleset>> = {
	botc: BOTC,
	werewolf: WEREWOLF,
	mafia: MAFIA
};

/** Every game the app plays, Blood on the Clocktower first. */
export const ALL_RULESETS: readonly Ruleset[] = Object.values(RULESETS);

/** The game with this id, if the app plays it. */
export function rulesetById(id: string): Ruleset | undefined {
	return Object.hasOwn(RULESETS, id) ? RULESETS[id] : undefined;
}

/** Every game the app plays, Blood on the Clocktower first. */
export const ALL_RULESETS: readonly Ruleset[] = Object.values(RULESETS);

/** The game with this id, if the app plays it. */
export function rulesetById(id: string): Ruleset | undefined {
	return Object.hasOwn(RULESETS, id) ? RULESETS[id] : undefined;
}

/**
 * The game a script's `_meta.ruleset` names, when the app plays it; anything else is ignored
 * with a warning, and the script plays Blood on the Clocktower.
 */
export function readRuleset(raw: unknown, warn: (message: string) => void): string | undefined {
	if (raw === undefined) return undefined;
	if (typeof raw === 'string' && rulesetById(raw)) return raw;
	const name = typeof raw === 'string' ? `“${raw}”` : 'that is not text';
	warn(`Ignored the game ${name}: not one this app plays.`);
	return undefined;
}

/** The ruleset a script plays: the one its `_meta` names, else Blood on the Clocktower. */
export function rulesetOf(script: { meta?: { ruleset?: string } } | undefined): Ruleset {
	const id = script?.meta?.ruleset;
	return (id && RULESETS[id]) || BOTC;
}
