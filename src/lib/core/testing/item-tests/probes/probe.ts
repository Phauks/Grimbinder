/**
 * A probe: one question a test may ask the engine (`format.ts`), such as how many votes an
 * execution needs. Each probe is one file in this folder, listed in `index.ts`, so the
 * questions a tests file can ask are a fixed list the engine answers, never code a file brings.
 */
import type { GameData, Script } from '#lib/core/data/index.ts';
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
}

export interface Probe {
	about: string;
	/** True when the probe asks about a game, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(input: ProbeInput, args: Record<string, unknown>): unknown;
}

/** The game so far, which every probe with `game` has. */
export function gameOf(input: ProbeInput): Scenario {
	if (!input.at) throw new Error('this probe needs a cast');
	return input.at;
}
