import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { FIRST_GAME } from './first-game.ts';

/** The games every device has, by the id and name all of them know, the first game first. */
export const APP_GAMES: readonly { id: string; name: string }[] = [FIRST_GAME, ...ALL_RULESETS];
