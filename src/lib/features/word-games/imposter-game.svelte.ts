/**
 * The Imposter game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was and New game offers the same players again. A record in
 * another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readImposter,
	startImposter,
	type ImposterGame,
	type ImposterSetup
} from '#lib/core/word-games/imposter.ts';
import { imposterResult } from '#lib/features/history/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:imposter-game:v1';
const SETUP_KEY = 'grim-games:imposter-setup:v1';

const DEFAULT_SETUP: ImposterSetup = { players: [], rounds: 2, list: 'places' };

function readSetup(raw: unknown): ImposterSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<ImposterSetup>;
	const texts = (v: unknown) =>
		Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined;
	return {
		players: texts(s.players) ?? DEFAULT_SETUP.players,
		rounds: typeof s.rounds === 'number' ? s.rounds : DEFAULT_SETUP.rounds,
		list: typeof s.list === 'string' ? s.list : DEFAULT_SETUP.list,
		ownWords: texts(s.ownWords) ?? [],
		grid: s.grid === true
	};
}

class ImposterStore {
	#game = $state.raw<ImposterGame | undefined>(readImposter(readStored(GAME_KEY)));

	get game(): ImposterGame | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): ImposterSetup {
		return readSetup(readStored(SETUP_KEY));
	}

	start(setup: ImposterSetup): void {
		writeStored(SETUP_KEY, setup);
		this.set(startImposter(setup));
	}

	set(game: ImposterGame | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, imposterResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay('imposter', game, imposterResult);
		this.#game = game;
		writeStored(GAME_KEY, game);
	}
}

export const imposter = new ImposterStore();
