/**
 * The Undercover game on this device: the game in play and the last setup, kept in
 * localStorage so a reload carries on where it was and New game offers the same players again.
 * A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readUndercover,
	startUndercover,
	type UndercoverGame,
	type UndercoverSetup
} from '#lib/core/word-games/undercover.ts';
import { undercoverResult } from '#lib/features/history/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:undercover-game:v1';
const SETUP_KEY = 'grim-games:undercover-setup:v1';

const DEFAULT_SETUP: UndercoverSetup = {
	players: [],
	list: 'animals',
	undercovers: 1,
	mrWhite: false
};

function readSetup(raw: unknown): UndercoverSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<UndercoverSetup>;
	const texts = (v: unknown) =>
		Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined;
	return {
		players: texts(s.players) ?? DEFAULT_SETUP.players,
		list: typeof s.list === 'string' ? s.list : DEFAULT_SETUP.list,
		ownWords: texts(s.ownWords) ?? [],
		undercovers: typeof s.undercovers === 'number' ? s.undercovers : DEFAULT_SETUP.undercovers,
		mrWhite: s.mrWhite === true
	};
}

class UndercoverStore {
	#game = $state.raw<UndercoverGame | undefined>(readUndercover(readStored(GAME_KEY)));

	get game(): UndercoverGame | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): UndercoverSetup {
		return readSetup(readStored(SETUP_KEY));
	}

	start(setup: UndercoverSetup): void {
		writeStored(SETUP_KEY, setup);
		this.set(startUndercover(setup));
	}

	set(game: UndercoverGame | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, undercoverResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay('undercover', game, undercoverResult);
		this.#game = game;
		writeStored(GAME_KEY, game);
	}
}

export const undercover = new UndercoverStore();
