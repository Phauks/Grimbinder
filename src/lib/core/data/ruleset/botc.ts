/**
 * Blood on the Clocktower as a ruleset: the setup sheet, nominations, the two win conditions
 * of the base game, and a Storyteller who decides the night. Its characters, jinxes and night
 * order stay in their own data (`data/rules/`, TPI's files). For now it is the only ruleset, so
 * every game plays it.
 */
import botc from './botc.json' with { type: 'json' };
import type { Ruleset } from './types.ts';

export const BOTC: Ruleset = botc as Ruleset;
