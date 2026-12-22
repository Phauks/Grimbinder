import type { GameId } from '#lib/core/model/index.ts';
import { labGameId } from '#lib/features/character-lab/lab-store.svelte.ts';
import { demoGameIds } from '#lib/features/showcase/demo-game-ids.ts';

/**
 * Whether a saved game is one the app made for one of its own pages, not the person's: the
 * Character Analyzer's game (plan M37) or the Features page's demo games (plan M95). Such a
 * game never shows in Join game's list, the menu's last game, History or New game's seats.
 */
export function isSideGame(gameId: GameId): boolean {
	return gameId === labGameId() || demoGameIds().includes(gameId);
}
