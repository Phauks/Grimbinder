/**
 * The Cheese Thief game on this device: the game in play and the last setup, kept in
 * localStorage so a reload carries on where it was and its setup screen offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import { readCheese, startCheese, type CheeseSetup } from '#lib/core/one-night/cheese-thief.ts';
import { cheeseThiefResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

/** Five minutes of talk unless the host sets another length (our default). */
const DEFAULT_SETUP: CheeseSetup = {
	players: [],
	fallMouse: false,
	clockSeconds: 300
};

function readSetup(raw: unknown): CheeseSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<CheeseSetup>;
	return {
		players:
			Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
				? s.players
				: DEFAULT_SETUP.players,
		fallMouse: s.fallMouse === true,
		clockSeconds: typeof s.clockSeconds === 'number' ? s.clockSeconds : DEFAULT_SETUP.clockSeconds
	};
}

export const cheeseThief = new TableStore({
	id: 'cheese-thief',
	read: readCheese,
	readSetup,
	start: startCheese,
	result: cheeseThiefResult
});
