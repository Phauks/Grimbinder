/**
 * Mafia as a ruleset: Dmitry Davidoff's game (1986, Moscow State University), as Wikipedia
 * describes it (https://en.wikipedia.org/wiki/Mafia_(party_game)). The mafiosi know each other
 * and are a third of the players, rounded to the nearest whole number, as Davidoff's rules
 * suggest; more than half of the players must vote to eliminate someone; and the mafia win once
 * they are as many as the villagers. The Villagers sit in the engine's Townsfolk type and the
 * Mafiosi in its Demon type, under this game's own names. Its characters are a bundled script's
 * own (the Mafia collection in `script-collections.json`).
 */
import mafia from './mafia.json' with { type: 'json' };
import { bundledGame } from './read.ts';
import type { Ruleset } from './types.ts';

export const MAFIA: Ruleset = bundledGame(mafia);
