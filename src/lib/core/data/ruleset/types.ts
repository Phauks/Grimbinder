/**
 * A ruleset: one social deduction game, described as data (Trevor, 2026-12-16: "a generic
 * social deduction engine, with port and seams for the kind of games ppl wanna play"). The
 * engine's core (seats, characters, deaths, the board, the live room) is shared; each part
 * below is a port, and a ruleset names the module that fills it. Blood on the Clocktower is
 * the first ruleset (`botc.json`); the spike and the plan for the others are in
 * /mnt/project-files/agnostic-games/.
 *
 * A port has only the modules some ruleset uses: a new game adds its own kind beside these.
 */

export type AlignmentId = string;

/**
 * One thing an alignment needs for its win; it wins when every condition holds.
 * - `eliminatedTag`: every player whose character carries this tag is dead (good: the Demon).
 * - `aliveAtMost`: no more than this many players live (evil: two).
 * - `matchesOthers`: its living players are at least as many as everyone else alive (the
 *   werewolves, once they equal the villagers).
 */
export type WinCondition =
	{ eliminatedTag: string } | { aliveAtMost: number } | { matchesOthers: true };

/**
 * A side of the game. Its win condition is what its players play for (Trevor, 2026-12-17: "it's
 * just a question of alignment is what is their win condition").
 */
export interface AlignmentRule {
	id: AlignmentId;
	name: string;
	/** Its players learn each other at the start. */
	informed: boolean;
	win: WinCondition[];
}

/**
 * One character type, in the game's own words, and the alignment its characters start with
 * (Trevor, 2026-12-17: each type is its own group, and alignment sets the win condition). No
 * alignment: the host chooses one when it is dealt (Travellers), or it is no player's character
 * (Fabled, Loric). Types are listed in the order the app shows them.
 */
export interface TypeRule extends Word {
	/** One of the engine's character types (`data/types.ts`), named in this game's words. */
	id: string;
	alignment?: AlignmentId;
}

/**
 * How characters are dealt. `table`: counts of each tag (a character type) by player count, the
 * setup sheet, from `min` to `max` players.
 */
export type SetupRule = {
	kind: 'table';
	min: number;
	max: number;
	counts: Record<string, Record<string, number>>;
};

/**
 * The day vote. `block`: nominations, where at least half the living puts a nominee on the block
 * and a later one needs more votes than the one there. `majority`: more than half the living
 * must vote to eliminate. `votes`: how the votes are taken
 * (Trevor, 2026-12-17: "In clocktower, votes are counted in sequence. In other games, it may be
 * at a single instance of time"): `sequence` goes round the circle one player at a time, `together`
 * takes every hand at the same moment.
 */
export type DayRule = { kind: 'block' | 'majority'; votes: 'sequence' | 'together' };

/** One word in its two forms, as people read it: "1 Outsider", "3 Outsiders". */
export interface Word {
	one: string;
	many: string;
}

export interface Terms {
	/** Who runs the game. */
	host: string;
	/** The day's elimination. */
	elimination: string;
	/** What a player is dealt. */
	role: string;
	/** The host's board of seats and tokens. */
	board: string;
}

export interface Ruleset {
	id: string;
	name: string;
	/**
	 * The ruleset's version, a whole number from 1 (Trevor, 2026-12-17: "modes will need to be
	 * verified against a version number of the game, in case there are updates"). It goes up
	 * whenever the ruleset's file changes (`ruleset.test.ts` pins each version's file), and a mode
	 * or special rule names the versions it was written for (`modes/games.ts`).
	 */
	version: number;
	/** Where the rules come from. */
	source: string;
	/** The game's own words, shown wherever the app names these parts: each game brings its own. */
	terms: Terms;
	types: TypeRule[];
	alignments: AlignmentRule[];
	setup: SetupRule;
	day: DayRule;
	/** What everyone sees when a player dies: nothing, or their character. */
	reveal: 'none' | 'character';
	/** What the dead may do: vote once more, or not at all. */
	dead: { speak: boolean; vote: 'once' | 'none' };
	/** `host`: the host decides what happens at night and what each player learns. */
	night: 'host';
}
