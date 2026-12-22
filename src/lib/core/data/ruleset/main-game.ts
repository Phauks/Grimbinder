/**
 * The app's main game: what New game opens on, what a builder starts a new thing for, and what
 * plays when a script, choice or file names no game. Changing it is this one line; code that
 * means Blood on the Clocktower itself (its editions, TPI's characters) names `BOTC` instead.
 */
import { BOTC } from './botc.ts';
import type { Ruleset } from './types.ts';

export const MAIN_GAME: Ruleset = BOTC;
