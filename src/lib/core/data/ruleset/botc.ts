/**
 * Blood on the Clocktower as a ruleset: the setup sheet, nominations, the two win conditions
 * of the base game, and a Storyteller who decides the night. Its characters, jinxes and night
 * order stay in their own data (`data/rules/`, TPI's files). A script that names no game plays
 * it.
 */
import botc from './botc.json' with { type: 'json' };
import { bundledGame } from './read.ts';
import type { Ruleset } from './types.ts';

export const BOTC: Ruleset = bundledGame(botc);
