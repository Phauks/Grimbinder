/** The one game mode the app ships, Standard. Every other mode is a Workshop item. */
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { gameFit } from './games.ts';
import type { GameMode } from './types.ts';
import { STANDARD, standardFor } from './library/standard.ts';

export { STANDARD, standardFor };

export const GAME_MODES: readonly GameMode[] = [STANDARD];

export function gameModeById(id: string): GameMode | undefined {
	return GAME_MODES.find((m) => m.id === id);
}

/**
 * The modes that shape a game's scripts (`game.scripts`, Teensyville's smaller ones), offered
 * by the Script builder's Game mode (Trevor, 2026-12-18). Pass the device's own list: the app
 * ships none. None for a game that has no such mode.
 */
export function scriptModes(ruleset: Ruleset, modes: readonly GameMode[] = GAME_MODES): GameMode[] {
	return modes.filter((m) => m.game?.scripts && gameFit(m, ruleset) !== 'other-game');
}
