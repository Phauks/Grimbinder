/**
 * The One Night game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was and its setup screen offers the same players and cards again. A
 * record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import {
	ONE_NIGHT_ROLES,
	readOneNight,
	startOneNight,
	type OneNightRole,
	type OneNightSetup
} from '#lib/core/one-night/one-night.ts';
import { oneNightResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

/** The rulebook's first game for 3 players, and five minutes of talk (our default). */
const DEFAULT_SETUP: OneNightSetup = {
	players: [],
	cards: { werewolf: 2, seer: 1, robber: 1, troublemaker: 1, villager: 1 },
	clockSeconds: 300
};

function readSetup(raw: unknown): OneNightSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<OneNightSetup>;
	const players =
		Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
			? s.players
			: DEFAULT_SETUP.players;
	const cards: Partial<Record<OneNightRole, number>> = {};
	for (const role of ONE_NIGHT_ROLES) {
		const n = (s.cards as Record<string, unknown> | undefined)?.[role];
		if (typeof n === 'number') cards[role] = n;
	}
	return {
		players,
		cards: Object.keys(cards).length ? cards : DEFAULT_SETUP.cards,
		clockSeconds: typeof s.clockSeconds === 'number' ? s.clockSeconds : DEFAULT_SETUP.clockSeconds
	};
}

export const oneNight = new TableStore({
	id: 'one-night',
	read: readOneNight,
	readSetup,
	start: startOneNight,
	result: oneNightResult
});
