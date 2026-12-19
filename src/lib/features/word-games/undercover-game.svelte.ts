/**
 * The Undercover game on this device: the game in play and the last setup, kept in
 * localStorage so a reload carries on where it was and New game offers the same players again.
 * A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readUndercover,
	startUndercover,
	type UndercoverSetup
} from '#lib/core/word-games/undercover.ts';
import { undercoverResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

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

export const undercover = new TableStore({
	id: 'undercover',
	read: readUndercover,
	readSetup,
	start: startUndercover,
	result: undercoverResult
});
