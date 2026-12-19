/**
 * The One Night game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was and its setup screen offers the same players and cards again. A
 * record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	ONE_NIGHT_ROLES,
	readOneNight,
	startOneNight,
	type OneNightGame,
	type OneNightRole,
	type OneNightSetup
} from '#lib/core/one-night/one-night.ts';
import type { OneNightTableSetup } from '#lib/core/one-night/one-night-party.ts';
import { oneNightResult } from '#lib/features/history/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:one-night-game:v1';
const SETUP_KEY = 'grim-games:one-night-setup:v1';

/** The rulebook's first game for 3 players, and five minutes of talk (our default). */
const DEFAULT_SETUP: OneNightSetup = {
	players: [],
	cards: { werewolf: 2, seer: 1, robber: 1, troublemaker: 1, villager: 1 },
	clockSeconds: 300
};

function readSetup(raw: unknown): OneNightSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<OneNightSetup>;
	const players =
		Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
			? s.players
			: DEFAULT_SETUP.players;
	const cards: Partial<Record<OneNightRole, number>> = {};
	for (const role of ONE_NIGHT_ROLES) {
		const n = (s.cards as Record<string, unknown> | undefined)?.[role];
		if (typeof n === 'number') cards[role] = n;
	}
	return {
		players,
		cards: Object.keys(cards).length ? cards : DEFAULT_SETUP.cards,
		clockSeconds: typeof s.clockSeconds === 'number' ? s.clockSeconds : DEFAULT_SETUP.clockSeconds
	};
}

class OneNightStore {
	#game = $state.raw<OneNightGame | undefined>(readOneNight(readStored(GAME_KEY)));

	get game(): OneNightGame | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): OneNightSetup {
		return readSetup(readStored(SETUP_KEY));
	}

	start(setup: OneNightSetup): void {
		writeStored(SETUP_KEY, setup);
		this.set(startOneNight(setup));
	}

	/** The same players and cards, dealt again. */
	again(): void {
		this.start(this.lastSetup());
	}

	/** A game started in a room: its setup kept for next time, with the typed names as they were. */
	remember(setup: OneNightTableSetup): void {
		writeStored(SETUP_KEY, { ...this.lastSetup(), ...setup });
	}

	set(game: OneNightGame | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, oneNightResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay('one-night', game, oneNightResult);
		this.#game = game;
		writeStored(GAME_KEY, game);
	}
}

export const oneNight = new OneNightStore();
