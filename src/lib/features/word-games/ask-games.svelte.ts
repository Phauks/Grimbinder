/**
 * The secret word games of questions played by their files (core/word-games/ask.ts) on this
 * device, a store for each: the game in play and the last setup, kept in localStorage so a reload
 * carries on where it was, the clock included, and its setup screen offers the same players and
 * words again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import type { AskRules } from '#lib/core/word-games/ask-rules.ts';
import { readAskGame, startAsk, type AskGame, type AskSetup } from '#lib/core/word-games/ask.ts';
import { OWN_WORDS } from '#lib/core/word-games/table.ts';
import { wordSources } from './word-sources.svelte.ts';
import { askResult } from '#lib/core/stats/table-results.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';
import { askGame } from '#lib/features/modes/table-games.ts';

export type AskStore = TableStore<AskGame, AskSetup>;

const texts = (raw: unknown): string[] =>
	Array.isArray(raw) && raw.every((x) => typeof x === 'string') ? raw : [];

/** The file the next game plays: as it is now, or the game in play's once it is gone. */
function rulesFor(id: string, inPlay: AskGame | undefined): AskRules {
	const rules = askGame(id) ?? inPlay?.rules;
	if (!rules) throw new Error(`no game of questions ${id}`);
	return rules;
}

/** The last setup, with the file's own start for whatever is missing or no longer offered. */
function readSetup(rules: AskRules | undefined, raw: unknown): AskSetup {
	const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<AskSetup>;
	return {
		players: texts(s.players),
		list:
			[s.list, rules?.word.list].find((list) => wordSources.hasList(list)) ??
			wordSources.wordLists[0]?.id ??
			OWN_WORDS,
		ownWords: texts(s.ownWords),
		seconds: typeof s.seconds === 'number' ? s.seconds : (rules?.questions.seconds ?? 300)
	};
}

function askStore(id: string): AskStore {
	const store: AskStore = new TableStore({
		id,
		read: (raw) => readAskGame(raw, id),
		readSetup: (raw) => readSetup(askGame(id), raw),
		start: (setup) => startAsk(rulesFor(id, store.game), setup),
		result: askResult
	});
	return store;
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, AskStore> = {};

/** This device's store for a secret word game of questions, made once. */
export const askGameStore = (id: string): AskStore => (stores[id] ??= askStore(id));
