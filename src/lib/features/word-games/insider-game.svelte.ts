/**
 * The Insider game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was, the clock included, and New game offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import { readInsider, startInsider, type InsiderSetup } from '#lib/core/word-games/insider.ts';
import { insiderResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

const DEFAULT_SETUP: InsiderSetup = { players: [], list: 'food', seconds: 300 };

function readSetup(raw: unknown): InsiderSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<InsiderSetup>;
	const texts = (v: unknown) =>
		Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined;
	return {
		players: texts(s.players) ?? DEFAULT_SETUP.players,
		list: typeof s.list === 'string' ? s.list : DEFAULT_SETUP.list,
		ownWords: texts(s.ownWords) ?? [],
		seconds: typeof s.seconds === 'number' ? s.seconds : DEFAULT_SETUP.seconds
	};
}

export const insider = new TableStore({
	id: 'insider',
	read: readInsider,
	readSetup,
	start: startInsider,
	result: insiderResult
});
