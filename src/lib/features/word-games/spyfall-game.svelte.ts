/**
 * The Spyfall game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was, the clock included, and New game offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readSpyfall,
	startSpyfall,
	type SpyfallGame,
	type SpyfallSetup
} from '#lib/core/word-games/spyfall.ts';
import { spyfallResult } from '#lib/features/history/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:spyfall-game:v1';
const SETUP_KEY = 'grim-games:spyfall-setup:v1';

const DEFAULT_SETUP: SpyfallSetup = { players: [], seconds: 480 };

function readSetup(raw: unknown): SpyfallSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<SpyfallSetup>;
	const players =
		Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
			? (s.players as string[])
			: DEFAULT_SETUP.players;
	return { players, seconds: typeof s.seconds === 'number' ? s.seconds : DEFAULT_SETUP.seconds };
}

class SpyfallStore {
	#game = $state.raw<SpyfallGame | undefined>(readSpyfall(readStored(GAME_KEY)));

	get game(): SpyfallGame | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): SpyfallSetup {
		return readSetup(readStored(SETUP_KEY));
	}

	start(setup: SpyfallSetup): void {
		writeStored(SETUP_KEY, setup);
		this.set(startSpyfall(setup));
	}

	set(game: SpyfallGame | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, spyfallResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay('spyfall', game, spyfallResult);
		this.#game = game;
		writeStored(GAME_KEY, game);
	}
}

export const spyfall = new SpyfallStore();
