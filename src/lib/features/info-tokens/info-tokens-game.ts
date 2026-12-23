/**
 * The game the Info tokens page lists cards for (Trevor, 2026-12-18: Info tokens chooses its
 * game), remembered on the device, so the Library's Edit cards opens the page on that game.
 */
// The Library's games, which what is read here may name.
import '#lib/features/modes/custom-games.svelte.ts';
import { DEFAULT_GAME, knownGame } from '#lib/core/data/game-characters.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:info-tokens:game:v1';

export function storedInfoTokensGame(): string {
	return knownGame(readStoredText(GAME_KEY)) ?? DEFAULT_GAME;
}

export function keepInfoTokensGame(game: string): void {
	writeStoredText(GAME_KEY, game === DEFAULT_GAME ? undefined : game);
}
