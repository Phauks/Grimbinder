/**
 * The game of A Fake Artist Goes to New York on this device: the game in play and the last
 * setup, kept in localStorage so a reload carries on where it was and New game offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	LAP_CHOICES,
	readFakeArtist,
	startFakeArtist,
	type FakeArtistGame,
	type FakeArtistSetup
} from '#lib/core/word-games/fake-artist.ts';
import { fakeArtistResult } from '#lib/features/history/table-games.ts';
import { stampTablePlay } from '#lib/features/history/table-plays.ts';
import { keepOnEnd } from '#lib/features/history/table-records.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const GAME_KEY = 'grim-games:fake-artist-game:v1';
const SETUP_KEY = 'grim-games:fake-artist-setup:v1';

const DEFAULT_SETUP: FakeArtistSetup = { players: [], laps: 2, list: 'animals' };

function readSetup(raw: unknown): FakeArtistSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<FakeArtistSetup>;
	const texts = (v: unknown) =>
		Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined;
	return {
		players: texts(s.players) ?? DEFAULT_SETUP.players,
		laps: (LAP_CHOICES as readonly unknown[]).includes(s.laps) ? s.laps! : DEFAULT_SETUP.laps,
		list: typeof s.list === 'string' ? s.list : DEFAULT_SETUP.list,
		ownWords: texts(s.ownWords) ?? []
	};
}

class FakeArtistStore {
	#game = $state.raw<FakeArtistGame | undefined>(readFakeArtist(readStored(GAME_KEY)));

	get game(): FakeArtistGame | undefined {
		return this.#game;
	}

	/** The setup New game last started, for the next one. */
	lastSetup(): FakeArtistSetup {
		return readSetup(readStored(SETUP_KEY));
	}

	start(setup: FakeArtistSetup): void {
		writeStored(SETUP_KEY, setup);
		this.set(startFakeArtist(setup));
	}

	set(game: FakeArtistGame | undefined): void {
		// A round that ends here goes into History (Trevor, 2026-12-18).
		keepOnEnd(this.#game, game, fakeArtistResult);
		// Still going, it is the device's Last game and in Join game.
		stampTablePlay('fake-artist', game, fakeArtistResult);
		this.#game = game;
		writeStored(GAME_KEY, game);
	}
}

export const fakeArtist = new FakeArtistStore();
