import { demonBluffs } from '#lib/core/modes/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { bluffsInGame } from '#lib/features/bluffs/bluffs.ts';
import { gameModeOf } from './game-mode.ts';

/**
 * Whether the game's Demon learns bluffs: false in a mode without them (Sushi Buffet and
 * Whale Buffet, Trevor 2026-10-18), or in a game whose Demons get no evil info (Werewolf,
 * Trevor 2026-12-17). For the Demon info step, the bluffs sheet and Character selection.
 */
export function gameHasDemonBluffs(game: Game, characters: CharacterLookup): boolean {
	const mode = gameModeOf(game.gameId);
	return (mode ? demonBluffs(mode) : true) && bluffsInGame(game, characters);
}
