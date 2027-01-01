/**
 * Every part a game can set, in the order the format guide and the Game designer show them.
 * Each is one file in this folder (`part.ts`): adding a part is a new file and a line here,
 * and the reader (`read.ts`), the `Ruleset` type and the builder take it up from this list.
 */
import { ALIGNMENTS } from './alignments.ts';
import { COMMUNICATION } from './communication.ts';
import { DAY } from './day.ts';
import { DEATH } from './death.ts';
import { HOST } from './host.ts';
import { LATE_PLAYERS } from './latePlayers.ts';
import { NARRATOR } from './narrator.ts';
import { NIGHT } from './night.ts';
import { NOMINATIONS } from './nominations.ts';
import { PLAYER_STATS } from './playerStats.ts';
import { ROUNDS } from './rounds.ts';
import { RULEBOOK } from './rulebook.ts';
import { SCRIPTS } from './scripts.ts';
import { SECRET_CHOICES } from './secretChoices.ts';
import { SETUP } from './setup.ts';
import { TERMS } from './terms.ts';
import { TYPES } from './types.ts';

export const GAME_PARTS = {
	terms: TERMS,
	host: HOST,
	narrator: NARRATOR,
	types: TYPES,
	alignments: ALIGNMENTS,
	setup: SETUP,
	latePlayers: LATE_PLAYERS,
	playerStats: PLAYER_STATS,
	secretChoices: SECRET_CHOICES,
	scripts: SCRIPTS,
	day: DAY,
	nominations: NOMINATIONS,
	death: DEATH,
	night: NIGHT,
	rounds: ROUNDS,
	rulebook: RULEBOOK,
	communication: COMMUNICATION
} as const;

export type GamePartKey = keyof typeof GAME_PARTS;
