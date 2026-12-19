/**
 * The Cheese Thief game on this device: the game in play and the last setup, kept in
 * localStorage so a reload carries on where it was and its setup screen offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readCheese,
	startCheese,
	type CheeseGame,
	type CheeseSetup
} from '#lib/core/one-night/cheese-thief.ts';
import type { CheeseTableSetup } from '#lib/core/one-night/cheese-party.ts';
import { cheeseThiefResult } from '#lib/features/history/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:cheese-thief-game:v1';
const SETUP_KEY = 'grim-games:cheese-thief-setup:v1';

/** Five minutes of talk unless the host sets another length (our default). */
const DEFAULT_SETUP: CheeseSetup = {
	players: [],
	fallMouse: false,
	clockSeconds: 300
};

function readSetup(raw: unknown): CheeseSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<CheeseSetup>;
	return {
		players:
			Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
				? s.players
				: DEFAULT_SETUP.players,
		fallMouse: s.fallMouse === true,
		clockSeconds: typeof s.clockSeconds === 'number' ? s.clockSeconds : DEFAULT_SETUP.clockSeconds
	};
}

class CheeseStore {
	#game = $state.raw<CheeseGame | undefined>(readCheese(readStored(GAME_KEY)));

	get game(): CheeseGame | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): CheeseSetup {
		return readSetup(readStored(SETUP_KEY));
	}

	start(setup: CheeseSetup): void {
		writeStored(SETUP_KEY, setup);
		this.set(startCheese(setup));
	}

	/** The same players, dealt and rolled again. */
	again(): void {
		this.start(this.lastSetup());
	}

	/** A game started in a room: its setup kept for next time, with the typed names as they were. */
	remember(setup: CheeseTableSetup): void {
		writeStored(SETUP_KEY, { ...this.lastSetup(), ...setup });
	}

	set(game: CheeseGame | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, cheeseThiefResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay('cheese-thief', game, cheeseThiefResult);
		this.#game = game;
		writeStored(GAME_KEY, game);
	}
}

export const cheeseThief = new CheeseStore();
