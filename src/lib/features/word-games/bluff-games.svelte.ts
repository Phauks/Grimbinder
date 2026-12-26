/**
 * The games of made-up answers played by their files (core/word-games/bluff.ts) on this device,
 * a store for each: the game in play and the last setup, kept in localStorage so a reload carries
 * on where it was, and its setup screen offers the same players again. A record in another format
 * reads as none (never migrated, Trevor 2026-11-10).
 */
import type { BluffRules } from '#lib/core/word-games/bluff-rules.ts';
import {
	readBluffGame,
	startBluff,
	type BluffGame,
	type BluffSetup
} from '#lib/core/word-games/bluff.ts';
import { ALL_KINDS } from '#lib/core/word-games/questions.ts';
import { wordSources } from './word-sources.svelte.ts';
import { bluffResult } from '#lib/core/stats/table-results.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { bluffGame } from '#lib/features/modes/table-games.ts';

export type BluffStore = TableStore<BluffGame, BluffSetup>;

/** The file the next game plays: as it is now, or the game in play's once it is gone. */
function rulesFor(id: string, inPlay: BluffGame | undefined): BluffRules {
	const rules = bluffGame(id) ?? inPlay?.rules;
	if (!rules) throw new Error(`no game of made-up answers ${id}`);
	return rules;
}

/** The last setup, with the file's own start for whatever is missing or no longer offered. */
function readSetup(rules: BluffRules | undefined, raw: unknown): BluffSetup {
	const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<BluffSetup>;
	return {
		players:
			Array.isArray(s.players) && s.players.every((x) => typeof x === 'string') ? s.players : [],
		turns: typeof s.turns === 'number' ? s.turns : (rules?.turns.first ?? 1),
		kind:
			[s.kind, rules?.answers.kind].find((kind) =>
				wordSources.questionKinds.some((k) => k.id === kind)
			) ?? ALL_KINDS
	};
}

function bluffStore(id: string): BluffStore {
	const store: BluffStore = new TableStore({
		id,
		read: (raw) => readBluffGame(raw, id),
		readSetup: (raw) => readSetup(bluffGame(id), raw),
		start: (setup) => startBluff(rulesFor(id, store.game), setup),
		result: (game) => bluffResult(game, t('history.role.player'))
	});
	return store;
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, BluffStore> = {};

/** This device's store for a game of made-up answers, made once. */
export const bluffGameStore = (id: string): BluffStore => (stores[id] ??= bluffStore(id));
