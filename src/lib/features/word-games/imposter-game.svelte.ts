/**
 * The Imposter game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was and New game offers the same players again. A record in
 * another format reads as none (never migrated, Trevor 2026-11-10).
 */
import { readImposter, startImposter, type ImposterSetup } from '#lib/core/word-games/imposter.ts';
import { imposterResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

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

export const imposter = new TableStore({
	id: 'imposter',
	read: readImposter,
	readSetup,
	start: startImposter,
	result: imposterResult
});
