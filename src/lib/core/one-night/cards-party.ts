/**
 * A one night game of cards as moves a seat makes (Trevor, 2026-12-18: "Design for multiple
 * options"). One phone passed round and each player's own device play the same moves: on one
 * phone the device makes them for whoever holds it, and in a room the room server makes them for
 * each phone (core/party), sending every phone only what its seat may see. Every move is checked
 * here, so a phone can't make one its card doesn't allow.
 */
import type { Actor, PartyRules } from '../party/types.ts';
import {
	centrePlaces,
	copies,
	copy,
	isCentre,
	learnedBy,
	learnsLater,
	look,
	lookOf,
	move,
	moveOf,
	nightCards,
	readCards,
	result,
	roleAtDawn,
	setupProblem,
	startCards,
	took,
	voted,
	wakesAs,
	type Card,
	type CardGame,
	type CardSetup,
	type Learned,
	type Look,
	type Move
} from './cards.ts';
import { otherSeats, roundFinished, rulesOf, type NightResult } from './night.ts';
import { cardsOf, nightRules, type NightRules } from './rules.ts';
import {
	daySeatView,
	isDayAction,
	isSeat,
	nightTableView,
	nightWaitingOn,
	parseDayAction,
	tableDay,
	type DayAction,
	type DaySeatView,
	type NightTableView
} from './table-day.ts';
import { isPlaces, seatNames } from './table-votes.ts';

/** A game's setup as the host sends it to the room: the players are whoever joined. */
export type CardTableSetup = Omit<CardSetup, 'players'>;

export type CardAction =
	/** A copying card copies another player's. */
	| { type: 'copy'; seat: number }
	/** A swap (none to skip an optional one); it ends the seat's first round. */
	| { type: 'move'; places: number[] }
	/** A look at cards; none to skip an optional one. */
	| { type: 'look'; places: number[] }
	/** The seat has finished this round of the night. */
	| { type: 'done' }
	| DayAction;

const day = tableDay<CardGame>({ finished: roundFinished, voted, took });

const copyPending = (game: CardGame, seat: number): boolean =>
	copies(game, seat) && game.choices[seat]?.copy === undefined;

/** Still to choose before the first round can end: a copy, then any swap. */
const nightChoicePending = (game: CardGame, seat: number): boolean =>
	copyPending(game, seat) || (!!moveOf(game, seat) && game.choices[seat]?.move === undefined);

const lookPending = (game: CardGame, seat: number): boolean =>
	!!lookOf(game, seat) && game.choices[seat]?.look === undefined;

function validLook(game: CardGame, seat: number, places: number[]): boolean {
	const can = lookOf(game, seat);
	if (!can || new Set(places).size !== places.length) return false;
	if (places.length === 0) return can.optional;
	if (places.length === 1 && can.seats.includes(places[0])) return true;
	return places.length === can.centre && places.every((p) => isPlace(game, p) && isCentre(game, p));
}

const isPlace = (game: CardGame, place: number): boolean => game.dealt[place] !== undefined;

/** The game after `by` makes `action`, or why they may not. */
export function cardAct(
	game: CardGame,
	by: Actor,
	action: CardAction,
	now: number
): CardGame | string {
	if (isDayAction(action)) return day.act(game, by, action, now);
	if (by === 'host' || !isSeat(game, by)) return 'seat';
	const done = game.done[by];
	switch (action.type) {
		case 'copy': {
			if (game.phase !== 'night' || done) return 'phase';
			if (!copyPending(game, by)) return 'card';
			if (!isSeat(game, action.seat) || action.seat === by) return 'target';
			return copy(game, by, action.seat);
		}
		case 'move': {
			if (game.phase !== 'night' || done) return 'phase';
			const can = copyPending(game, by) ? undefined : moveOf(game, by);
			if (!can || game.choices[by]?.move !== undefined) return 'card';
			const places = [...new Set(action.places)];
			const fits =
				places.length === action.places.length &&
				places.every((p) => can.places.includes(p)) &&
				(places.length === can.count || (can.optional && places.length === 0));
			if (!fits) return 'target';
			return day.finish(move(game, by, places), by, now);
		}
		case 'look': {
			if (game.phase !== 'learn' || done) return 'phase';
			if (!lookPending(game, by)) return 'card';
			if (!validLook(game, by, action.places)) return 'target';
			return look(game, by, action.places);
		}
		case 'done': {
			if ((game.phase !== 'night' && game.phase !== 'learn') || done) return 'phase';
			if (game.phase === 'night' && nightChoicePending(game, by)) return 'choice';
			if (game.phase === 'learn' && lookPending(game, by)) return 'choice';
			return day.finish(game, by, now);
		}
	}
}

/** What one seat may see: their own card, their own choices, and what their role learned. */
export interface CardSeatView extends DaySeatView {
	seat: number;
	/** The card they were dealt. */
	card: string;
	/** The role they act as: a copying card as what it copied. */
	role: string;
	/** Whose card they copied. */
	copied?: number;
	/** Finished this round of the night. */
	done: boolean;
	/** A copy still to make: whose card they may. */
	copy?: number[];
	/** A swap still to make. */
	move?: Move;
	/** In the first round: their role finds something out in the second. */
	later?: true;
	/** A look still to make. */
	look?: Look;
	/** What their role learned, from the second round on. */
	learned?: Learned[];
}

export function cardSeatView(game: CardGame, seat: number): CardSeatView {
	const choice = game.choices[seat] ?? {};
	const done = game.done[seat] ?? false;
	const view: CardSeatView = {
		seat,
		card: game.dealt[seat].role,
		role: wakesAs(game, seat),
		done,
		...daySeatView(game, seat)
	};
	if (choice.copy !== undefined) view.copied = choice.copy;
	if (game.phase === 'night' && !done) {
		if (copyPending(game, seat)) view.copy = otherSeats(game, seat);
		else {
			const can = choice.move === undefined ? moveOf(game, seat) : undefined;
			if (can) view.move = can;
			if (learnsLater(game, seat)) view.later = true;
		}
	}
	if (game.phase !== 'night') view.learned = learnedBy(game, seat);
	if (game.phase === 'learn' && !done && lookPending(game, seat)) view.look = lookOf(game, seat);
	return view;
}

/** What every player sees: the table, the cards in play, and every card once it is over. */
export interface CardTableView extends NightTableView {
	/** The cards in the game, in the game's role order: never where they lie. */
	deck: string[];
	/** Places past the players' are the centre's. */
	centre: number[];
	/** Once it is over: who died, every card as dealt and at dawn, the votes, who won. */
	end?: {
		dead: number[];
		dealt: Card[];
		dawn: Card[];
		votes?: (number | null)[];
		result: NightResult;
	};
}

export function cardTableView(game: CardGame, now: number): CardTableView {
	const roles = rulesOf(game).types.map((type) => type.id);
	const view: CardTableView = {
		...nightTableView(game, now, (seat) => roleAtDawn(game)(seat)),
		deck: game.dealt.map((c) => c.role).sort((a, b) => roles.indexOf(a) - roles.indexOf(b)),
		centre: centrePlaces(game)
	};
	if (game.phase === 'done') {
		view.end = {
			dead: game.out ?? [],
			dealt: game.dealt,
			dawn: nightCards(game).dawn,
			result: result(game)
		};
		if (game.votes) view.end.votes = game.votes;
	}
	return view;
}

/** A move as a device sent it, checked for shape only. */
export function parseCardAction(rules: NightRules, raw: unknown): CardAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'done':
			return { type: 'done' };
		case 'copy':
			return Number.isInteger(a.seat) ? { type: 'copy', seat: a.seat as number } : null;
		case 'move':
		case 'look':
			// Two seats at most, or as many centre cards as there are.
			return isPlaces(a.places, Math.max(2, cardsOf(rules).centre))
				? { type: a.type, places: a.places }
				: null;
		default:
			return parseDayAction(a, rules.setup.max);
	}
}

/** The host's setup, checked for `seats` players; none when it can't start. */
export function parseCardSetup(
	rules: NightRules,
	raw: unknown,
	seats: number
): CardTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { cards: rawCards, clockSeconds } = raw as Record<string, unknown>;
	if (typeof rawCards !== 'object' || rawCards === null) return null;
	if (clockSeconds !== undefined && !Number.isInteger(clockSeconds)) return null;
	const cards: Record<string, number> = {};
	for (const { id } of rules.types) {
		const n = (rawCards as Record<string, unknown>)[id];
		if (n === undefined) continue;
		if (!Number.isInteger(n) || (n as number) < 0) return null;
		if (n) cards[id] = n as number;
	}
	const setup: CardTableSetup = { cards, clockSeconds: clockSeconds as number | undefined };
	const players = Array.from({ length: seats }, (_, s) => String(s + 1));
	return setupProblem(rules, { ...setup, players }) ? null : setup;
}

export type CardParty = PartyRules<
	CardTableSetup,
	CardGame,
	CardAction,
	CardSeatView,
	CardTableView
>;

/** A game of cards as a party game, for the room server and the registry. */
export const cardParty = (rules: NightRules): CardParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	reads: (state) => readCards(state) !== undefined,
	parseSetup: (raw, seats) => parseCardSetup(rules, raw, seats),
	start: (setup, names, random) =>
		startCards(rules, { ...setup, players: seatNames(names) }, random),
	parseAction: (raw) => parseCardAction(rules, raw),
	act: (game, by, action, _random, now) => cardAct(game, by, action, now),
	seatView: (game, seat) => cardSeatView(game, seat),
	tableView: (game, now) => cardTableView(game, now),
	waitingOn: (game) => nightWaitingOn(game)
});

/** One Night in the room (core/party/registry.ts). */
export const ONE_NIGHT_PARTY: CardParty = cardParty(nightRules('one-night'));
