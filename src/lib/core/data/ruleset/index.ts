/**
 * Every ruleset the app plays, and which one a script plays. A script names its game in its
 * `_meta` (`ruleset`, an app extension); one that names none plays the main game (`main-game.ts`).
 */
import type { MadeFonts } from '#lib/core/data/fonts.ts';
import { BOTC } from './botc.ts';
import { MAIN_GAME } from './main-game.ts';
import { libraryGame } from './moved-games.ts';
import { readGame } from './read.ts';
import type { Ruleset } from './types.ts';
import { ULTIMATE_WEREWOLF } from './ultimate-werewolf.ts';

const RULESETS: Readonly<Record<string, Ruleset>> = {
	botc: BOTC,
	'ultimate-werewolf': ULTIMATE_WEREWOLF
};

/** Every game the app plays, Blood on the Clocktower first. */
export const ALL_RULESETS: readonly Ruleset[] = Object.values(RULESETS);

/** Whether the game with this id comes with the app, so every device has it. */
export const isBundledGame = (id: string): boolean => Object.hasOwn(RULESETS, id);

/** The game on the board with this id, if this device has it: the app's own, or the Library's. */
export function rulesetById(id: string): Ruleset | undefined {
	return isBundledGame(id) ? RULESETS[id] : libraryGame(id)?.ruleset;
}

/**
 * The game a script's `_meta.ruleset` names, when the app plays it; anything else is ignored
 * with a warning, and the script plays the main game.
 */
export function readRuleset(raw: unknown, warn: (message: string) => void): string | undefined {
	if (raw === undefined) return undefined;
	if (typeof raw === 'string' && rulesetById(raw)) return raw;
	const name = typeof raw === 'string' ? `“${raw}”` : 'that is not text';
	warn(`Ignored the game ${name}: not one this app plays.`);
	return undefined;
}

/**
 * A script's game (`_meta`): the whole game it carries (`game`, a game changed by a mode or one
 * of one's own), else the game `ruleset` names. One from the Library comes whole, so the script
 * keeps playing it anywhere. A carried game that doesn't read is ignored with a warning, as is
 * a name the app doesn't play.
 */
export function readScriptGame(
	raw: { game?: unknown; ruleset?: unknown },
	warn: (message: string) => void
): { game?: Ruleset; ruleset?: string } {
	const game = raw.game === undefined ? undefined : readGame(raw.game);
	if (game?.ok) return { game: game.ruleset, ruleset: game.ruleset.id };
	if (game) warn(`Ignored the game it carries: ${game.issues.join('; ')}.`);
	const ruleset = readRuleset(raw.ruleset, warn);
	if (!ruleset) return {};
	return isBundledGame(ruleset)
		? { ruleset }
		: { game: rulesetById(ruleset), ruleset: rulesetById(ruleset)?.id };
}

/**
 * The ruleset a script plays: the whole game it carries (`meta.game`, a game changed by a mode
 * or one of one's own), else the bundled game its `meta.ruleset` names, else the app's
 * main game.
 */
export function rulesetOf(
	script: { meta?: { ruleset?: string; game?: Ruleset } } | undefined
): Ruleset {
	if (script?.meta?.game) return script.meta.game;
	const id = script?.meta?.ruleset;
	return (id && rulesetById(id)) || MAIN_GAME;
}

/** The fonts a script shows in: its own for each part it sets, else its game's. */
export function madeFontsOf(
	script: { meta?: { ruleset?: string; game?: Ruleset; fonts?: MadeFonts } } | undefined
): MadeFonts {
	return { ...rulesetOf(script).fonts, ...script?.meta?.fonts };
}
