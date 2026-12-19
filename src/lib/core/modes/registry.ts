/** The game modes the app ships, Standard first, then A–Z. */
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { gameFit } from './games.ts';
import type { GameMode } from './types.ts';
import { STANDARD, standardAbout, standardFor } from './library/standard.ts';
import { FLESH_AND_BONE } from './library/flesh-and-bone.ts';
import { SUSHI_BUFFET } from './library/sushi-buffet.ts';
import { TEENSYVILLE } from './library/teensyville.ts';
import { TWO_TOWNS } from './library/two-towns.ts';
import { TWO_GAMES_AT_ONCE } from './library/two-games-at-once.ts';
import { WHALE_BUFFET } from './library/whale-buffet.ts';

export { STANDARD, standardAbout, standardFor };

export const GAME_MODES: readonly GameMode[] = [
	STANDARD,
	FLESH_AND_BONE,
	SUSHI_BUFFET,
	TEENSYVILLE,
	TWO_GAMES_AT_ONCE,
	TWO_TOWNS,
	WHALE_BUFFET
];

export function gameModeById(id: string): GameMode | undefined {
	return GAME_MODES.find((m) => m.id === id);
}

/**
 * The game's modes that shape its scripts (`game.scripts`, Teensyville's smaller ones), offered
 * by the Script builder's Game mode (Trevor, 2026-12-18). None for a game that has no such mode.
 */
export function scriptModes(ruleset: Ruleset): GameMode[] {
	return GAME_MODES.filter((m) => m.game?.scripts && gameFit(m, ruleset) !== 'other-game');
}
