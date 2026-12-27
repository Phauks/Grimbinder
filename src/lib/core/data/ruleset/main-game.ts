/**
 * The game a script, character, choice or file plays when it names none: the one that comes with
 * the app (`core/data/games/first-game.ts`). These are its rules alone, which screens read before
 * its file, with its characters, has loaded; `npm run main-game` writes them from the file.
 */
import rules from './main-game.json' with { type: 'json' };
import { bundledGame } from './read.ts';
import type { Ruleset } from './types.ts';

export const MAIN_GAME: Ruleset = bundledGame(rules);
