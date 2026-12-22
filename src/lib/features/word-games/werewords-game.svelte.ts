/**
 * The Werewords game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was, the clock included, and New game offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readWerewords,
	startWerewords,
	type WerewordsSetup
} from '#lib/core/word-games/werewords.ts';
import { werewordsResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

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

export const werewords = new TableStore({
	id: 'werewords',
	read: readWerewords,
	readSetup,
	start: startWerewords,
	result: werewordsResult
});
