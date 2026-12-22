/**
 * The One Night game on this device: the game in play and the last setup, kept in localStorage
 * so a reload carries on where it was and its setup screen offers the same players and cards again. A
 * record in another format reads as none (never migrated, Trevor 2026-11-10).
 */
import { readCards, startCards, type CardSetup } from '#lib/core/one-night/cards.ts';
import { cardsOf, nightRules } from '#lib/core/one-night/rules.ts';
import { cardNightResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';

const RULES = nightRules('one-night');

/** The cards of a first game, as the game's file has them, and five minutes of talk (our default). */
const DEFAULT_SETUP: CardSetup = {
	players: [],
	cards: cardsOf(RULES).first ?? {},
	clockSeconds: 300
};

function readSetup(raw: unknown): CardSetup {
	if (typeof raw !== 'object' || raw === null) return DEFAULT_SETUP;
	const s = raw as Partial<CardSetup>;
	const players =
		Array.isArray(s.players) && s.players.every((x) => typeof x === 'string')
			? s.players
			: DEFAULT_SETUP.players;
	const cards: Record<string, number> = {};
	for (const { id: role } of RULES.types) {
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
	read: readCards,
	readSetup,
	start: (setup) => startCards(RULES, setup),
	result: cardNightResult
});
