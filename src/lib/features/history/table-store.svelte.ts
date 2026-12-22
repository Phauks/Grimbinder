/**
 * One game played on its own screen, on this device: the game in play and the setup New game
 * last started, kept in localStorage so a reload carries on where it was and the next game
 * offers the same players again. A round that ends goes into History, and one still going is the
 * device's Last game and in Join game. Every such game's store is one of these (code-health
 * review C4, 2026-12-19: eight stores were copies of each other). A record in another format
 * reads as none (never migrated, Trevor 2026-11-10).
 */
import type { TableResult } from '#lib/core/stats/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { countGame } from '#lib/features/errors/counts.ts';
import { stampTablePlay } from './table-plays.ts';
import { keepOnEnd } from './table-records.ts';

/** What a game's store needs from its rules. */
export interface TableRules<G, S> {
	/** Its id in New game's Game drop-down, which names its stored records. */
	id: string;
	/** A stored game, or none when it is in another format. */
	read(raw: unknown): G | undefined;
	/** A stored setup, its defaults for what is missing. */
	readSetup(raw: unknown): S;
	start(setup: S): G;
	/** How it ended, once it has. */
	result(game: G): TableResult | undefined;
}

type Players = { players?: readonly string[]; names?: readonly string[] };

export class TableStore<G extends Players, S extends { players: readonly string[] }> {
	readonly #rules: TableRules<G, S>;
	readonly #gameKey: string;
	readonly #setupKey: string;
	#game = $state.raw<G | undefined>();

	constructor(rules: TableRules<G, S>) {
		this.#rules = rules;
		this.#gameKey = `grim-games:${rules.id}-game:v1`;
		this.#setupKey = `grim-games:${rules.id}-setup:v1`;
		this.#game = rules.read(readStored(this.#gameKey));
	}

	get game(): G | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): S {
		return this.#rules.readSetup(readStored(this.#setupKey));
	}

	/** The names New game last started with, for its Keep seats. */
	lastPlayers(): readonly string[] {
		return this.lastSetup().players.filter((name) => name.trim());
	}

	/** Keep seats off: the next setup starts with no players, the rest of it as it was. */
	forgetPlayers(): void {
		writeStored(this.#setupKey, { ...this.lastSetup(), players: [] });
	}

	start(setup: S): void {
		writeStored(this.#setupKey, setup);
		this.set(this.#rules.start(setup));
		countGame('game-started');
	}

	/** The same players, dealt again. */
	again(): void {
		this.start(this.lastSetup());
	}

	/** A game started in a room: its setup kept for next time, with the typed names as they were. */
	remember(setup: Partial<S>): void {
		writeStored(this.#setupKey, { ...this.lastSetup(), ...setup });
	}

	set(game: G | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, this.#rules.result);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay(this.#rules.id, game, this.#rules.result);
		this.#game = game;
		writeStored(this.#gameKey, game);
	}
}
