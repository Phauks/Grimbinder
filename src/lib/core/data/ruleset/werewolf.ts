/**
 * Werewolf as a ruleset, from Andrew Plotkin's rules (https://www.eblong.com/zarf/werewolf.html,
 * which he calls folk culture and asks only for credit): two Werewolves among the Villagers,
 * a lynch by a majority of the living, each dead player's card shown, and the Werewolves win
 * once they equal the Villagers. The Villagers sit in the engine's Townsfolk type and the
 * Werewolves in its Demon type, under this game's own names. Its characters are a bundled
 * script's own (`data/scripts/werewolf-*.json`).
 */
import werewolf from './werewolf.json' with { type: 'json' };
import { bundledGame } from './read.ts';
import type { Ruleset } from './types.ts';

export const WEREWOLF: Ruleset = bundledGame(werewolf);
