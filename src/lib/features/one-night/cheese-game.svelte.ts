/**
 * The Cheese Thief game on this device: the game in play and the last setup, kept in
 * localStorage so a reload carries on where it was and its setup screen offers the same
 * players again. A record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import { readDice, startDice, type DiceSetup } from '#lib/core/one-night/dice.ts';
import { nightRules } from '#lib/core/one-night/rules.ts';
import { diceNightResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

const RULES = nightRules('cheese-thief');

/** Five minutes of talk unless the host sets another length (our default). */
const DEFAULT_SETUP: DiceSetup = {
	players: [],
	optional: [],
	clockSeconds: 300
};

function readSetup(raw: unknown): DiceSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<DiceSetup>;
	return {
		players:
			Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
				? s.players
				: DEFAULT_SETUP.players,
		optional: Array.isArray(s.optional)
			? s.optional.filter((id) => RULES.types.some((type) => type.id === id && type.optional))
			: DEFAULT_SETUP.optional,
		clockSeconds: typeof s.clockSeconds === 'number' ? s.clockSeconds : DEFAULT_SETUP.clockSeconds
	};
}

export const cheeseThief = new TableStore({
	id: 'cheese-thief',
	read: readDice,
	readSetup,
	start: (setup) => startDice(RULES, setup),
	result: diceNightResult
});
