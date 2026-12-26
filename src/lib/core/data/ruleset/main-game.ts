/**
 * The game a script, character, choice or file plays when it names none. A file in TPI's format
 * names no game, and it is Blood on the Clocktower's, so this is too for as long as the app has
 * its characters. What New game and other new things open on is `FIRST_GAME`
 * (`core/data/games/first-game.ts`).
 */
import { BOTC } from './botc.ts';
import type { Ruleset } from './types.ts';

export const MAIN_GAME: Ruleset = BOTC;
