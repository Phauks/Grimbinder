/**
 * The one night games on this device, a store for each: the game in play and the last setup, kept
 * in localStorage so a reload carries on where it was and its setup screen offers the same
 * players and cards again. A record in another format reads as none (never migrated, Trevor
 * 2026-11-10).
 */
import { readCards, startCards, type CardGame, type CardSetup } from '#lib/core/one-night/cards.ts';
import { readDice, startDice, type DiceGame, type DiceSetup } from '#lib/core/one-night/dice.ts';
import { rulesOf, type NightGame } from '#lib/core/one-night/night.ts';
import type { NightRules } from '#lib/core/one-night/rules.ts';
import { cardNightResult, diceNightResult } from '#lib/features/history/table-games.ts';
import { TableStore } from '#lib/features/history/table-store.svelte.ts';
import { nightGame } from '#lib/features/modes/table-games.ts';

export type CardStore = TableStore<CardGame, CardSetup>;
export type DiceStore = TableStore<DiceGame, DiceSetup>;

/** Five minutes of talk unless the host sets another length (our default). */
const CLOCK = 300;

/** What a game's stores read of its file now: none once it is gone from the Library. */
type Rules = NightRules | undefined;

/** The file the next game plays: as it is now, or the game in play's once it is gone. */
function rulesFor(id: string, inPlay: NightGame | undefined): NightRules {
	const rules = nightGame(id) ?? (inPlay && rulesOf(inPlay));
	if (!rules) throw new Error(`no one night game ${id}`);
	return rules;
}

function readTable(raw: unknown): { players: string[]; clockSeconds: number; rest: object } {
	const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<CardSetup>;
	return {
		players:
			Array.isArray(s.players) && s.players.every((x) => typeof x === 'string') ? s.players : [],
		clockSeconds: typeof s.clockSeconds === 'number' ? s.clockSeconds : CLOCK,
		rest: s
	};
}

/** The last cards the file still has, else a first game's, as the file has them. */
function readCardSetup(rules: Rules, raw: unknown): CardSetup {
	const { players, clockSeconds, rest } = readTable(raw);
	const last = (rest as { cards?: unknown }).cards;
	const cards: Record<string, number> = {};
	for (const { id } of rules?.types ?? []) {
		const n = (last as Record<string, unknown> | undefined)?.[id];
		if (typeof n === 'number') cards[id] = n;
	}
	const first = rules?.night.cards?.first ?? {};
	return { players, cards: Object.keys(cards).length ? cards : first, clockSeconds };
}

function readDiceSetup(rules: Rules, raw: unknown): DiceSetup {
	const { players, clockSeconds, rest } = readTable(raw);
	const { optional } = rest as { optional?: unknown };
	return {
		players,
		optional: Array.isArray(optional)
			? optional.filter((id) => rules?.types.some((type) => type.id === id && type.optional))
			: [],
		clockSeconds
	};
}

function cardStore(id: string): CardStore {
	const store: CardStore = new TableStore({
		id,
		read: readCards,
		readSetup: (raw) => readCardSetup(nightGame(id), raw),
		start: (setup) => startCards(rulesFor(id, store.game), setup),
		result: cardNightResult
	});
	return store;
}

function diceStore(id: string): DiceStore {
	const store: DiceStore = new TableStore({
		id,
		read: readDice,
		readSetup: (raw) => readDiceSetup(nightGame(id), raw),
		start: (setup) => startDice(rulesFor(id, store.game), setup),
		result: diceNightResult
	});
	return store;
}

// Made once for each game, and never read reactively: the stores themselves are.
const cardStores: Record<string, CardStore> = {};
const diceStores: Record<string, DiceStore> = {};

/** This device's store for a game of cards, made once. */
export const cardNight = (id: string): CardStore => (cardStores[id] ??= cardStore(id));

/** This device's store for a game of dice, made once. */
export const diceNight = (id: string): DiceStore => (diceStores[id] ??= diceStore(id));
