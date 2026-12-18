/**
 * A probe: one question a test may ask the engine (`format.ts`), such as how many votes an
 * execution needs. Each probe is one file in this folder exporting `probe`, found by
 * `index.ts`, so the questions a tests file can ask are a fixed list the engine answers, never
 * code a file brings. A probe that wraps one engine function takes its name (`starPass`); its
 * arguments are named as the function names them.
 */
import type { GameData, Script } from '#lib/core/data/index.ts';
import { characterLookup, type CharacterLookup } from '#lib/core/model/characters.ts';
import type { Scenario } from '../../scenario.ts';
import type { ArgSpec } from '../format.ts';

/** What a probe reads: the script the tests play on and, when it needs one, the game so far. */
export interface ProbeInput {
	script: Script;
	data: GameData;
	/** The script's load problems, as plain messages. */
	problems: string[];
	/** The game so far; set for every probe with `game`. */
	at?: Scenario;
	/** The warning codes of the last step, for the `warnings` probe. */
	warnings?: string[];
}

export interface Probe {
	/** The id a tests file names the probe by. */
	id: string;
	about: string;
	/** True when the probe asks about a game, so its test needs a cast. */
	game: boolean;
	/**
	 * Its arguments by name. A `seat` or `seats` argument reaches `run` as seat ids; an `any`
	 * argument reaches it with each "@seat" text turned into that seat's id.
	 */
	args: Record<string, ArgSpec>;
	run(input: ProbeInput, args: Record<string, unknown>): unknown;
}

/** The game so far, which every probe with `game` has. */
export function gameOf(input: ProbeInput): Scenario {
	if (!input.at) throw new Error('this probe needs a cast');
	return input.at;
}

/** The characters the probe may name: the game's, or the script's when there is no game. */
export function lookupOf(input: ProbeInput): CharacterLookup {
	return input.at?.characters ?? characterLookup(input.data, input.script);
}
