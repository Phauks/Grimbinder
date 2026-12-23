/**
 * The secret word games played by their files (core/word-games/clues.ts) on this device, a store
 * for each: the game in play and the last setup, kept in localStorage so a reload carries on
 * where it was and its setup screen offers the same players and words again. A record in another
 * format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	readClues,
	startClues,
	type ClueGame,
	type ClueSetup
} from '#lib/core/word-games/clues.ts';
import { oddRoles, roundChoices, wordRules, type WordRules } from '#lib/core/word-games/rules.ts';
import { clueResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

export type ClueStore = TableStore<ClueGame, ClueSetup>;

const texts = (raw: unknown): string[] =>
	Array.isArray(raw) && raw.every((x) => typeof x === 'string') ? raw : [];

/** The last setup, with the file's own start for whatever is missing or no longer offered. */
function readSetup(rules: WordRules, raw: unknown): ClueSetup {
	const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<ClueSetup>;
	const counts: Record<string, number> = {};
	for (const { id, count } of oddRoles(rules)) {
		if (!count) continue;
		const last = s.counts?.[id];
		counts[id] = typeof last === 'number' ? last : count.first;
	}
	return {
		players: texts(s.players),
		rounds:
			s.rounds !== undefined && roundChoices(rules).includes(s.rounds)
				? s.rounds
				: (rules.clues.rounds?.first ?? 1),
		counts,
		list: typeof s.list === 'string' ? s.list : (rules.word.list ?? ''),
		ownWords: texts(s.ownWords),
		grid: s.grid === true
	};
}

function clueStore(id: string): ClueStore {
	const rules = wordRules(id);
	return new TableStore({
		id,
		read: (raw) => readClues(raw, id),
		readSetup: (raw) => readSetup(rules, raw),
		start: (setup) => startClues(rules, setup),
		result: clueResult
	});
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, ClueStore> = {};

/** This device's store for a secret word game, made once. */
export const clueGame = (id: string): ClueStore => (stores[id] ??= clueStore(id));
