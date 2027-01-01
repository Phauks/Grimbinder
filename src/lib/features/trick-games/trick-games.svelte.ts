/**
 * The trick-taking card games played by their files (core/trick-games) on this device, a store
 * for each: the game in play and the last players, kept in localStorage so a reload carries on
 * where it was. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import type { TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
import { trickResult } from '#lib/core/stats/table-results.ts';
import { readTrickGame, startTricks, type TrickGame } from '#lib/core/trick-games/game.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';
import { trickGame } from '#lib/features/modes/table-games.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** Who plays; the file says the rest. */
export interface TrickPlayers {
	players: string[];
}
export type TrickStore = TableStore<TrickGame, TrickPlayers>;

/** The file the next game plays: as it is now, or the game in play's once it is gone. */
function rulesFor(id: string, inPlay: TrickGame | undefined): TrickRules {
	const rules = trickGame(id) ?? inPlay?.rules;
	if (!rules) throw new Error(`no card game ${id}`);
	return rules;
}

function readSetup(raw: unknown): TrickPlayers {
	const { players } = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<TrickPlayers>;
	return {
		players: Array.isArray(players) && players.every((x) => typeof x === 'string') ? players : []
	};
}

function trickStore(id: string): TrickStore {
	const store: TrickStore = new TableStore({
		id,
		read: (raw) => readTrickGame(raw, id),
		readSetup,
		start: ({ players }) => startTricks(rulesFor(id, store.game), players),
		result: (game) => trickResult(game, t('history.role.player'))
	});
	return store;
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, TrickStore> = {};

/** This device's store for a trick-taking game, made once. */
export const trickGameStore = (id: string): TrickStore => (stores[id] ??= trickStore(id));
