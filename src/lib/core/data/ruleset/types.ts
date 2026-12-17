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

export type FactionId = string;

/**
 * One thing a faction needs for its win; it wins when every condition holds.
 * - `eliminatedTag`: every player whose character carries this tag is dead (good: the Demon).
 * - `aliveAtMost`: no more than this many players live (evil: two).
 */
export type WinCondition = { eliminatedTag: string } | { aliveAtMost: number };

export interface Faction {
	id: FactionId;
	name: string;
	/** Its players learn each other at the start. */
	informed: boolean;
	win: WinCondition[];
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
 * and a later one needs more votes than the one there.
 */
export type DayRule = { kind: 'block' };

/** One word in its two forms, as people read it: "1 Citizen", "3 Citizens". */
export interface Word {
	one: string;
	many: string;
}

export interface Terms {
	/** Who runs the game (Storyteller). */
	host: string;
	/** The day's elimination (Execution). */
	elimination: string;
	/** What a player is dealt (Character). */
	role: string;
	/** The host's board of seats and tokens (Binder). */
	board: string;
	/**
	 * Each character type's name, by the type's id. Trevor's picks for Blood on the Clocktower
	 * (2026-12-16, the IP-free names): Citizen, Outcast, Henchman, Beast, Stranger, Omen, Edict.
	 */
	types: Record<string, Word>;
}

export interface Ruleset {
	id: string;
	name: string;
	/** Where the rules come from. */
	source: string;
	/** The game's own words, shown wherever the app names these parts. */
	terms: Terms;
	factions: Faction[];
	setup: SetupRule;
	day: DayRule;
	/** What everyone sees when a player dies. */
	reveal: 'none';
	/** What the dead may do. */
	dead: { speak: boolean; vote: 'once' };
	/** `host`: the host decides what happens at night and what each player learns. */
	night: 'host';
}
