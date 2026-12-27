import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { currentGame } from '../games.ts';
import { GAME_MODE_FORMAT, type GameMode } from '../types.ts';

/** Standard's description for a game: Trevor's wording (2026-10-19) with the game's name. */
export function standardAbout(game: string): string {
	return `Normal rules for ${game}`;
}

/**
 * Standard, a game with no part changed, for the game being set up (Trevor, 2026-12-17: it "still
 * reads as blood on the clocktower when werewolf game is selected"): it names that game and its
 * rules' source. A game file names no authors, so none are credited.
 */
export function standardFor(ruleset: Ruleset): GameMode {
	return {
		format: GAME_MODE_FORMAT,
		id: 'standard',
		name: 'Standard',
		games: [currentGame(ruleset)],
		about: standardAbout(ruleset.name),
		sources: ruleset.source ? [{ title: ruleset.name, url: ruleset.source }] : [],
		setup: {}
	};
}

/** Standard for the main game. */
export const STANDARD: GameMode = standardFor(MAIN_GAME);
