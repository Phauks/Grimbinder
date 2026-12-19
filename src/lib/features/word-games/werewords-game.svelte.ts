/**
 * The Werewords game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was, the clock included, and New game offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readWerewords,
	startWerewords,
	type WerewordsGame,
	type WerewordsSetup
} from '#lib/core/word-games/werewords.ts';
import { werewordsResult } from '#lib/features/history/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:werewords-game:v1';
const SETUP_KEY = 'grim-games:werewords-setup:v1';

const DEFAULT_SETUP: WerewordsSetup = { players: [], list: 'food', seconds: 240 };

function readSetup(raw: unknown): WerewordsSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<WerewordsSetup>;
	const texts = (v: unknown) =>
		Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined;
	return {
		players: texts(s.players) ?? DEFAULT_SETUP.players,
		list: typeof s.list === 'string' ? s.list : DEFAULT_SETUP.list,
		ownWords: texts(s.ownWords) ?? [],
		seconds: typeof s.seconds === 'number' ? s.seconds : DEFAULT_SETUP.seconds
	};
}

class WerewordsStore {
	#game = $state.raw<WerewordsGame | undefined>(readWerewords(readStored(GAME_KEY)));

	get game(): WerewordsGame | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): WerewordsSetup {
		return readSetup(readStored(SETUP_KEY));
	}

	start(setup: WerewordsSetup): void {
		writeStored(SETUP_KEY, setup);
		this.set(startWerewords(setup));
	}

	set(game: WerewordsGame | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, werewordsResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay('werewords', game, werewordsResult);
		this.#game = game;
		writeStored(GAME_KEY, game);
	}
}

export const werewords = new WerewordsStore();
