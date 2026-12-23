/**
 * Quick guessing games as data (Trevor, 2026-12-22, the plan for every game in one format): each
 * player in turn guesses words from the others' clues before the clock runs out. Each is a game
 * file like any other (`data/ruleset/`), read by the same checks (`read-quick.ts`); the code
 * names no game, so another game of this shape is another file.
 *
 * Mechanics only come from each game's published rules (`source`); its text and art are not
 * copied. Names are the game's own (Trevor, 2026-12-17: "there is no need to rename or make fake
 * names").
 */
import headsUp from '#lib/core/data/ruleset/heads-up.json' with { type: 'json' };
import { bundledQuick, type QuickRules } from '#lib/core/data/ruleset/read-quick.ts';

export type { QuickRules };

export const QUICK_GAMES: readonly QuickRules[] = [headsUp].map(bundledQuick);

/** A bundled game's rules; an id the app doesn't bring is a bug in the caller. */
export function quickRules(id: string): QuickRules {
	const rules = QUICK_GAMES.find((game) => game.id === id);
	if (!rules) throw new Error(`unknown quick guessing game ${id}`);
	return rules;
}

export const isQuickGame = (id: string): boolean => QUICK_GAMES.some((game) => game.id === id);
