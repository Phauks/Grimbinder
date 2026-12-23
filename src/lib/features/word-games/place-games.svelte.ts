/**
 * The secret word games of places played by their files (core/word-games/place.ts) on this
 * device, a store for each: the game in play and the last setup, kept in localStorage so a reload
 * carries on where it was, the clock included, and its setup screen offers the same players
 * again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import type { PlaceRules } from '#lib/core/word-games/place-rules.ts';
import {
	placeRulesOf,
	readPlaceGame,
	startPlaces,
	type PlaceGame,
	type PlaceSetup
} from '#lib/core/word-games/place.ts';
import { placeResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';
import { placeGame } from '#lib/features/modes/table-games.ts';

export type PlaceStore = TableStore<PlaceGame, PlaceSetup>;

/** The file the next game plays: as it is now, or the game in play's once it is gone. */
function rulesFor(id: string, inPlay: PlaceGame | undefined): PlaceRules {
	const rules = placeGame(id) ?? (inPlay && placeRulesOf(inPlay));
	if (!rules) throw new Error(`no game of places ${id}`);
	return rules;
}

/** The last setup, with the file's own clock when it has none. */
function readSetup(rules: PlaceRules | undefined, raw: unknown): PlaceSetup {
	const { players, seconds } = (
		typeof raw === 'object' && raw !== null ? raw : {}
	) as Partial<PlaceSetup>;
	return {
		players: Array.isArray(players) && players.every((x) => typeof x === 'string') ? players : [],
		seconds: typeof seconds === 'number' ? seconds : (rules?.questions.seconds ?? 480)
	};
}

function placeStore(id: string): PlaceStore {
	const store: PlaceStore = new TableStore({
		id,
		read: (raw) => readPlaceGame(raw, id),
		readSetup: (raw) => readSetup(placeGame(id), raw),
		start: (setup) => startPlaces(rulesFor(id, store.game), setup),
		result: placeResult
	});
	return store;
}

// Made once for each game, and never read reactively: the stores themselves are.
const stores: Record<string, PlaceStore> = {};

/** This device's store for a secret word game of places, made once. */
export const placeGameStore = (id: string): PlaceStore => (stores[id] ??= placeStore(id));
