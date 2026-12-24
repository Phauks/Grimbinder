/**
 * The quick guessing games played by their files (core/word-games/quick.ts) on this device, a
 * store for each: the game in play and the last setup, kept in localStorage so a reload carries
 * on where it was, the clock included, and its setup screen offers the same players and words
 * again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import type { QuickRules } from '#lib/core/word-games/quick-rules.ts';
import {
	quickRulesOf,
	readQuickGame,
	startQuick,
	type QuickGame,
	type QuickSetup
} from '#lib/core/word-games/quick.ts';
import { sourceWords } from '#lib/core/word-games/table.ts';
import { WORD_LISTS } from '#lib/core/word-games/word-lists.ts';
import { quickResult } from '#lib/core/stats/table-results.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { quickGame } from '#lib/features/modes/table-games.ts';

export type QuickStore = TableStore<QuickGame, QuickSetup>;

const texts = (raw: unknown): string[] =>
	Array.isArray(raw) && raw.every((x) => typeof x === 'string') ? raw : [];

/** The file the next game plays: as it is now, or the game in play's once it is gone. */
function rulesFor(id: string, inPlay: QuickGame | undefined): QuickRules {
	const rules = quickGame(id) ?? (inPlay && quickRulesOf(inPlay));
	if (!rules) throw new Error(`no quick guessing game ${id}`);
	return rules;
}

/** The last setup, with the file's own start for whatever is missing or no longer offered. */
function readSetup(rules: QuickRules | undefined, raw: unknown): QuickSetup {
	const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<QuickSetup>;
	return {
		players: texts(s.players),
		list:
			[s.list, rules?.words.list].find(
				(list) => typeof list === 'string' && sourceWords(list, [])
			) ?? WORD_LISTS[0].id,
		ownWords: texts(s.ownWords),
		seconds: typeof s.seconds === 'number' ? s.seconds : (rules?.turns.seconds ?? 60)
	};
}

function quickStore(id: string): QuickStore {
	const store: QuickStore = new TableStore({
		id,
		read: (raw) => readQuickGame(raw, id),
		readSetup: (raw) => readSetup(quickGame(id), raw),
		start: (setup) => startQuick(rulesFor(id, store.game), setup),
		result: (game) => quickResult(game, t('history.role.player'))
	});
	return store;
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, QuickStore> = {};

/** This device's store for a quick guessing game, made once. */
export const quickGameStore = (id: string): QuickStore => (stores[id] ??= quickStore(id));
