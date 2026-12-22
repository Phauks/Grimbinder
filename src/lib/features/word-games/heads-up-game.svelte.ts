/**
 * The game of Heads Up! on this device: the game in play and the last setup, kept in
 * localStorage so a reload carries on where it was and New game offers the same players again.
 */
import { readHeadsUp, startHeadsUp, type HeadsUpSetup } from '#lib/core/word-games/heads-up.ts';
import { headsUpResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

/** A minute a turn, as the app of the same name (apps.apple.com/us/app/id623592465). */
const DEFAULT_SETUP: HeadsUpSetup = { players: [], seconds: 60, list: 'movies' };

function readSetup(raw: unknown): HeadsUpSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<HeadsUpSetup>;
	const texts = (v: unknown) =>
		Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined;
	return {
		players: texts(s.players) ?? DEFAULT_SETUP.players,
		seconds: typeof s.seconds === 'number' ? s.seconds : DEFAULT_SETUP.seconds,
		list: typeof s.list === 'string' ? s.list : DEFAULT_SETUP.list,
		ownWords: texts(s.ownWords) ?? []
	};
}

export const headsUp = new TableStore({
	id: 'heads-up',
	read: readHeadsUp,
	readSetup,
	start: startHeadsUp,
	result: headsUpResult
});
