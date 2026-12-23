/**
 * The secret word games played by their files (core/word-games/clues.ts) on this device, a store
 * for each: the game in play and the last setup, kept in localStorage so a reload carries on
 * where it was and its setup screen offers the same players and words again. A record in another
 * format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	MASTER,
	readClues,
	rulesOf,
	startClues,
	type ClueGame,
	type ClueSetup
} from '#lib/core/word-games/clues.ts';
import {
	countChoices,
	oddRoles,
	roundChoices,
	type WordRules
} from '#lib/core/word-games/rules.ts';
import { sourceWords } from '#lib/core/word-games/table.ts';
import { WORD_LISTS } from '#lib/core/word-games/word-lists.ts';
import { clueResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';
import { wordGame } from '#lib/features/modes/table-games.ts';

export type ClueStore = TableStore<ClueGame, ClueSetup>;

const texts = (raw: unknown): string[] =>
	Array.isArray(raw) && raw.every((x) => typeof x === 'string') ? raw : [];

/** What a game's store reads of its file now: none once it is gone from the Library. */
type Rules = WordRules | undefined;

/** The file the next game plays: as it is now, or the game in play's once it is gone. */
function rulesFor(id: string, inPlay: ClueGame | undefined): WordRules {
	const rules = wordGame(id) ?? (inPlay && rulesOf(inPlay));
	if (!rules) throw new Error(`no secret word game ${id}`);
	return rules;
}

/** Whether the words can still come from this source: a list the app has, typed, or a writer. */
const offers = (rules: Rules, list: string): boolean =>
	list === MASTER ? !!rules?.word.master : !!sourceWords(list, []);

/** The last setup, with the file's own start for whatever is missing or no longer offered. */
function readSetup(rules: Rules, raw: unknown): ClueSetup {
	const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<ClueSetup>;
	const counts: Record<string, number> = {};
	for (const role of rules ? oddRoles(rules) : []) {
		if (!role.count) continue;
		const last = s.counts?.[role.id];
		counts[role.id] =
			last !== undefined && countChoices(role).includes(last) ? last : role.count.first;
	}
	return {
		players: texts(s.players),
		rounds:
			rules && s.rounds !== undefined && roundChoices(rules).includes(s.rounds)
				? s.rounds
				: (rules?.clues.rounds?.first ?? 1),
		counts,
		list:
			[s.list, rules?.word.list].find((list) => typeof list === 'string' && offers(rules, list)) ??
			WORD_LISTS[0].id,
		ownWords: texts(s.ownWords),
		grid: s.grid === true
	};
}

function clueStore(id: string): ClueStore {
	const store: ClueStore = new TableStore({
		id,
		read: (raw) => readClues(raw, id),
		readSetup: (raw) => readSetup(wordGame(id), raw),
		start: (setup) => startClues(rulesFor(id, store.game), setup),
		result: clueResult
	});
	return store;
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, ClueStore> = {};

/** This device's store for a secret word game, made once. */
export const clueGame = (id: string): ClueStore => (stores[id] ??= clueStore(id));
