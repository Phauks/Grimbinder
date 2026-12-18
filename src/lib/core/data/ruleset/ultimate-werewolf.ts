/**
 * Ultimate Werewolf as a ruleset, from the Ultimate Edition rulebook (Bezier Games;
 * https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook): one Werewolf for 6 to 8
 * players, two for 9 to 11 and three for 12 to 15, an execution by a majority of the living, each
 * dead player's role shown, and the Werewolves win once they equal the Villagers. Trevor
 * (2026-12-18) asked for every role, built in stages; the roles that need no new rules part come
 * first, as the Ultimate Werewolf collection's script.
 */
import ultimateWerewolf from './ultimate-werewolf.json' with { type: 'json' };
import { bundledGame } from './read.ts';
import type { Ruleset } from './types.ts';

export const ULTIMATE_WEREWOLF: Ruleset = bundledGame(ultimateWerewolf);
