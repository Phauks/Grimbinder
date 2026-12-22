/**
 * The game of A Fake Artist Goes to New York on this device: the game in play and the last
 * setup, kept in localStorage so a reload carries on where it was and New game offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	LAP_CHOICES,
	readFakeArtist,
	startFakeArtist,
	type FakeArtistSetup
} from '#lib/core/word-games/fake-artist.ts';
import { fakeArtistResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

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

export const fakeArtist = new TableStore({
	id: 'fake-artist',
	read: readFakeArtist,
	readSetup,
	start: startFakeArtist,
	result: fakeArtistResult
});
