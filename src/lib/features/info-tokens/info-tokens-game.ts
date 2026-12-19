/**
 * The game the Info tokens page lists cards for (Trevor, 2026-12-18: Info tokens chooses its
 * game), remembered on the device, so the Library's Edit cards opens the page on that game.
 */
import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:info-tokens:game:v1';

export function storedInfoTokensGame(): string {
	const stored = readStoredText(GAME_KEY);
	return ALL_RULESETS.find((r) => r.id === stored)?.id ?? DEFAULT_GAME;
}

export function keepInfoTokensGame(game: string): void {
	writeStoredText(GAME_KEY, game === DEFAULT_GAME ? undefined : game);
}
