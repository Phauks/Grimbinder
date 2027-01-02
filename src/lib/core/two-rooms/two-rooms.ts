/**
 * A game of two rooms (Trevor, 2026-12-18: option A, "Each player's phone"): the players are
 * split between two rooms; each round the rooms' leaders send hostages to the other room, and
 * when the last round ends, whether the two cards that decide the game are in the same room says
 * which side won. The sides, cards and rounds are the game's file (`rules.ts`); this is how a
 * game moves on. It runs as a party game (core/party), so the room server holds the deal and
 * each phone sees its own card only.
 */
import { MOST_PLAYERS, NEITHER, roundLengthFits } from '#lib/core/data/ruleset/read-rooms.ts';
import type { Actor, PartyRules, Random } from '#lib/core/party/types.ts';
import {
	cardOf,
	extraCards,
	planFrom,
	planOf,
	sidesOf,
	type RoomsParts,
	type RoomsRules
} from './rules.ts';

/** The two rooms, 0 and 1 (shown as Room 1 and Room 2). */
export type RoomIndex = 0 | 1;

export interface TwoRoomsSetup {
	/** How many rounds, one of the game's plans. */
	rounds: number;
	/** The extra cards dealt, each once. */
	extras: string[];
	/** Each round's length in seconds, as the host sets it (its plan's to start from). */
	seconds: number[];
}

export type Phase =
	/** Cards dealt and rooms told; the host starts the first round. */
	| 'ready'
	/** The clock runs; leaders are chosen and changed. */
	| 'round'
	/** Time is up: each leader picks hostages. */
	| 'pick'
	/** Both rooms picked: the leaders meet and send them over. */
	| 'swap'
	/** The last swap is done: cards that predict answer before the cards are shown. */
	| 'predict'
	| 'done';

export interface Clock {
	/** Milliseconds left, as of `since` (or now, while stopped). */
	left: number;
	since?: number;
}

export interface TwoRoomsState {
	names: string[];
	/** Each seat's card id. */
	cards: string[];
	/** Each seat's room now. */
	rooms: RoomIndex[];
	/** Each round's length in seconds and hostages per room. */
	seconds: number[];
	hostages: number[];
	/** The round being played, from 0. */
	round: number;
	phase: Phase;
	clock: Clock;
	/** Each room's leader, or none yet. */
	leaders: [number | null, number | null];
	/** Who each seat points at to lead their room (usurping), or none. */
	points: (number | null)[];
	/** Each room's hostages, once its leader has picked them. */
	picks: [number[] | null, number[] | null];
	/** Each room's leader has sent their hostages over. */
	sent: [boolean, boolean];
	/** Each seat's answer, for cards that predict: a side's id, or `NEITHER`. */
	predictions: (string | null)[];
}

export type TwoRoomsAction =
	| { type: 'begin' }
	| { type: 'appoint'; seat: number }
	| { type: 'point'; seat: number | null }
	| { type: 'time-up' }
	| { type: 'hostages'; seats: number[] }
	| { type: 'send' }
	| { type: 'predict'; team: string };

/**
 * The deck for `players` players: the two who decide the game, then as many of each side's as
 * come out even, the odd one for a player over, and the extras.
 */
export function deck(rules: RoomsParts, players: number, extras: readonly string[]): string[] {
	const { seek, hide } = rules.rooms.meet;
	const rest = players - extras.length;
	const odd = rest % 2 === 1 ? rules.types.filter((card) => card.dealt === 'odd') : [];
	const each = (rest - odd.length - 2) / 2;
	return [
		hide,
		seek,
		...rules.types
			.filter((card) => card.dealt === 'rest')
			.flatMap((card) => Array<string>(each).fill(card.id)),
		...odd.map((card) => card.id),
		...extras
	];
}

/** Each round's hostages per room for `players` players, in a game of `rounds` rounds. */
export function hostagePlan(rules: RoomsParts, players: number, rounds: number): number[] {
	const rows = planOf(rules, rounds)?.hostages ?? [];
	return [...(rows.findLast((row) => players >= row.from) ?? rows[0]).each];
}

/** What keeps a setup from starting, or none. */
export function setupProblem(
	rules: RoomsParts,
	players: number,
	setup: TwoRoomsSetup
): 'players' | 'rounds' | 'clock' | 'extras' | undefined {
	if (players < rules.setup.min || players > rules.setup.max) return 'players';
	const plan = planOf(rules, setup.rounds);
	if (!plan || players < planFrom(rules, plan)) return 'rounds';
	if (setup.seconds.length !== setup.rounds || !setup.seconds.every(roundLengthFits))
		return 'clock';
	// The two who decide the game and one more of each side stay, whatever is added.
	if (players - setup.extras.length < 4) return 'extras';
	return undefined;
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** A new game: cards dealt, the table split as evenly as it goes, the first clock set. */
export function start(
	rules: RoomsParts,
	setup: TwoRoomsSetup,
	names: readonly string[],
	random: Random
): TwoRoomsState {
	const cards = shuffle(deck(rules, names.length, setup.extras), random);
	const order = shuffle(
		names.map((_, seat) => seat),
		random
	);
	const rooms: RoomIndex[] = names.map(() => 0);
	order.forEach((seat, i) => (rooms[seat] = (i % 2) as RoomIndex));
	return {
		names: [...names],
		cards,
		rooms,
		seconds: [...setup.seconds],
		hostages: hostagePlan(rules, names.length, setup.rounds),
		round: 0,
		phase: 'ready',
		clock: { left: setup.seconds[0] * 1000 },
		leaders: [null, null],
		points: names.map(() => null),
		picks: [null, null],
		sent: [false, false],
		predictions: names.map(() => null)
	};
}

/** Time left on the clock at `now`. */
export const clockLeft = (clock: Clock, now: number): number =>
	Math.max(0, clock.left - (clock.since === undefined ? 0 : now - clock.since));

/** The seats in room `room`. */
export const inRoom = (state: TwoRoomsState, room: RoomIndex): number[] =>
	state.rooms.flatMap((r, seat) => (r === room ? [seat] : []));

/** How many hostages room `room` sends this round: never its leader, so never all of it. */
export function hostagesDue(state: TwoRoomsState, room: RoomIndex): number {
	return Math.min(state.hostages[state.round] ?? 0, inRoom(state, room).length - 1);
}

/** Seats holding a card that predicts, who answer before the cards are shown. */
const predictors = (rules: RoomsParts, state: TwoRoomsState): number[] =>
	state.cards.flatMap((id, seat) => {
		const wins = cardOf(rules, id)?.wins;
		return wins && 'predicts' in wins ? [seat] : [];
	});

const isSeat = (state: TwoRoomsState, seat: unknown): seat is number =>
	Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < state.names.length;

/**
 * `seat`'s room changes leader when more than half of it points at the same player (the
 * rulebook's usurping); everyone's hand goes down then.
 */
function usurped(state: TwoRoomsState, room: RoomIndex): TwoRoomsState {
	const members = inRoom(state, room);
	const counts = new Map<number, number>();
	for (const seat of members) {
		const target = state.points[seat];
		if (target !== null && state.rooms[target] === room)
			counts.set(target, (counts.get(target) ?? 0) + 1);
	}
	const winner = [...counts].find(([, count]) => count * 2 > members.length)?.[0];
	if (winner === undefined) return state;
	const leaders: TwoRoomsState['leaders'] = [...state.leaders];
	leaders[room] = winner;
	return {
		...state,
		leaders,
		points: state.points.map((p, seat) => (state.rooms[seat] === room ? null : p))
	};
}

/** The hostages change rooms; the next round starts, or the game moves to its end. */
function swap(rules: RoomsParts, state: TwoRoomsState, now: number): TwoRoomsState {
	const moving = new Set([...(state.picks[0] ?? []), ...(state.picks[1] ?? [])]);
	const rooms = state.rooms.map((r, seat) => (moving.has(seat) ? ((1 - r) as RoomIndex) : r));
	const round = state.round + 1;
	const base = {
		...state,
		rooms,
		picks: [null, null] as TwoRoomsState['picks'],
		sent: [false, false] as TwoRoomsState['sent'],
		points: state.points.map(() => null)
	};
	if (round < state.seconds.length) {
		return {
			...base,
			round,
			phase: 'round',
			clock: { left: state.seconds[round] * 1000, since: now }
		};
	}
	return {
		...base,
		phase: predictors(rules, state).length ? 'predict' : 'done',
		clock: { left: 0 }
	};
}

/** The game after `by` acts, or why it may not. */
export function act(
	rules: RoomsParts,
	state: TwoRoomsState,
	by: Actor,
	action: TwoRoomsAction,
	now: number
): TwoRoomsState | string {
	if (action.type === 'begin') {
		if (state.phase !== 'ready') return 'phase';
		return { ...state, phase: 'round', clock: { ...state.clock, since: now } };
	}
	if (action.type === 'time-up') {
		if (state.phase !== 'round') return 'phase';
		if (clockLeft(state.clock, now) > 0) return 'early';
		return { ...state, phase: 'pick', clock: { left: 0 }, points: state.points.map(() => null) };
	}
	if (by === 'host') return 'seat';
	const room = state.rooms[by];
	if (room === undefined) return 'seat';
	switch (action.type) {
		case 'appoint': {
			// Another player names a room's first leader; nobody names themselves.
			if (!['ready', 'round', 'pick'].includes(state.phase)) return 'phase';
			if (state.leaders[room] !== null) return 'led';
			if (!isSeat(state, action.seat) || action.seat === by || state.rooms[action.seat] !== room)
				return 'target';
			const leaders: TwoRoomsState['leaders'] = [...state.leaders];
			leaders[room] = action.seat;
			return { ...state, leaders };
		}
		case 'point': {
			// Only while the round still has time (the rulebook's usurping).
			if (state.phase !== 'round' || clockLeft(state.clock, now) <= 0) return 'phase';
			if (state.leaders[room] === null) return 'unled';
			if (
				action.seat !== null &&
				(!isSeat(state, action.seat) || state.rooms[action.seat] !== room)
			)
				return 'target';
			const points = state.points.map((p, seat) => (seat === by ? action.seat : p));
			return usurped({ ...state, points }, room);
		}
		case 'hostages': {
			if (state.phase !== 'pick') return 'phase';
			if (state.leaders[room] !== by) return 'leader';
			if (state.picks[room]) return 'picked';
			const seats = [...new Set(action.seats)];
			if (
				seats.length !== hostagesDue(state, room) ||
				seats.some((s) => !isSeat(state, s) || s === by || state.rooms[s] !== room)
			)
				return 'target';
			const picks: TwoRoomsState['picks'] = [...state.picks];
			picks[room] = seats;
			const next = { ...state, picks };
			return picks[0] && picks[1] ? { ...next, phase: 'swap' } : next;
		}
		case 'send': {
			if (state.phase !== 'swap') return 'phase';
			if (state.leaders[room] !== by) return 'leader';
			const sent: TwoRoomsState['sent'] = [...state.sent];
			sent[room] = true;
			return sent[0] && sent[1] ? swap(rules, { ...state, sent }, now) : { ...state, sent };
		}
		case 'predict': {
			if (state.phase !== 'predict') return 'phase';
			if (!predictors(rules, state).includes(by)) return 'card';
			if (action.team !== NEITHER && !sidesOf(rules).includes(action.team)) return 'target';
			if (state.predictions[by] !== null) return 'answered';
			const predictions = state.predictions.map((p, seat) => (seat === by ? action.team : p));
			const next = { ...state, predictions };
			return predictors(rules, next).every((s) => next.predictions[s] !== null)
				? { ...next, phase: 'done' }
				: next;
		}
	}
}

/** The side that won: by whether the two cards that decide the game ended in the same room. */
export function winningTeam(rules: RoomsParts, state: TwoRoomsState): string {
	const { seek, hide } = rules.rooms.meet;
	const [together, apart] = sidesOf(rules);
	const roomOf = (id: string) => state.rooms[state.cards.indexOf(id)];
	return roomOf(seek) === roomOf(hide) ? together : apart;
}

/** Whether each seat won, once the game is done: with its side, or by its own card. */
export function results(rules: RoomsParts, state: TwoRoomsState): boolean[] {
	const winner = winningTeam(rules, state);
	const roomOf = (id: string) => state.rooms[state.cards.indexOf(id)];
	return state.cards.map((id, seat) => {
		const card = cardOf(rules, id);
		if (!card?.wins) return card?.alignment === winner;
		if ('predicts' in card.wins) return state.predictions[seat] === winner;
		return 'with' in card.wins
			? roomOf(card.wins.with) === state.rooms[seat]
			: roomOf(card.wins.away) !== state.rooms[seat];
	});
}

/** What one seat sees: their card and room, their room's hostages, and every card at the end. */
export interface TwoRoomsSeatView {
	seat: number;
	card: string;
	/** Its side, by its id. */
	team: string;
	room: RoomIndex;
	/** Their room's hostages, once its leader picked them. */
	picks?: number[];
	/** Their own answer, where their card predicts. */
	prediction?: string;
	/** Their card asks them to predict now. */
	predicts: boolean;
}

/** What every phone at the table sees. */
export interface TwoRoomsTableView {
	names: string[];
	rooms: RoomIndex[];
	round: number;
	rounds: number;
	seconds: number[];
	/** Hostages each room sends this round. */
	hostages: [number, number];
	phase: Phase;
	/** Time left as the view is made, and whether it runs: a phone counts on from when it arrives, so its own clock's drift never matters. */
	clock: { left: number; running: boolean };
	leaders: [number | null, number | null];
	points: (number | null)[];
	/** Both rooms' hostages, once both are picked: they are walking over. */
	picks?: [number[], number[]];
	sent: [boolean, boolean];
	/** Players may show only their colour (`rooms.colourFrom`). */
	colourShare: boolean;
	/** At the end: every card, every answer, who won. */
	cards?: string[];
	predictions?: (string | null)[];
	/** The side that won, by its id. */
	winner?: string;
	won?: boolean[];
}

export function seatView(rules: RoomsParts, state: TwoRoomsState, seat: number): TwoRoomsSeatView {
	const id = state.cards[seat];
	const room = state.rooms[seat];
	const view: TwoRoomsSeatView = {
		seat,
		card: id,
		team: cardOf(rules, id)?.alignment ?? '',
		room,
		predicts: state.phase === 'predict' && predictors(rules, state).includes(seat)
	};
	const picks = state.picks[room];
	if (picks) view.picks = picks;
	const prediction = state.predictions[seat];
	if (prediction) view.prediction = prediction;
	return view;
}

export function tableView(rules: RoomsParts, state: TwoRoomsState, now: number): TwoRoomsTableView {
	const view: TwoRoomsTableView = {
		names: state.names,
		rooms: state.rooms,
		round: state.round,
		rounds: state.seconds.length,
		seconds: state.seconds,
		hostages: [hostagesDue(state, 0), hostagesDue(state, 1)],
		phase: state.phase,
		clock: { left: clockLeft(state.clock, now), running: state.clock.since !== undefined },
		leaders: state.leaders,
		points: state.points,
		sent: state.sent,
		colourShare: state.names.length >= (rules.rooms.colourFrom ?? Infinity)
	};
	if (state.phase === 'swap' && state.picks[0] && state.picks[1])
		view.picks = [state.picks[0], state.picks[1]];
	if (state.phase === 'done') {
		view.cards = state.cards;
		view.predictions = state.predictions;
		view.winner = winningTeam(rules, state);
		view.won = results(rules, state);
	}
	return view;
}

/** The seats the game waits on: leaders to pick or send, cards to predict. */
export function waitingOn(rules: RoomsParts, state: TwoRoomsState): number[] {
	const leaders = ([0, 1] as const).flatMap((room) => {
		const leader = state.leaders[room];
		if (leader === null) return [];
		if (state.phase === 'pick' && !state.picks[room]) return [leader];
		if (state.phase === 'swap' && !state.sent[room]) return [leader];
		return [];
	});
	if (state.phase === 'predict')
		return predictors(rules, state).filter((seat) => state.predictions[seat] === null);
	return leaders;
}

const isSeatList = (v: unknown): v is number[] =>
	Array.isArray(v) && v.length <= MOST_PLAYERS && v.every((s) => Number.isInteger(s));

export function parseAction(raw: unknown): TwoRoomsAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'begin':
		case 'time-up':
		case 'send':
			return { type: a.type };
		case 'appoint':
			return Number.isInteger(a.seat) ? { type: 'appoint', seat: a.seat as number } : null;
		case 'point':
			return a.seat === null || Number.isInteger(a.seat)
				? { type: 'point', seat: a.seat as number | null }
				: null;
		case 'hostages':
			return isSeatList(a.seats) ? { type: 'hostages', seats: a.seats } : null;
		case 'predict':
			return typeof a.team === 'string' ? { type: 'predict', team: a.team } : null;
		default:
			return null;
	}
}

export function parseSetup(rules: RoomsParts, raw: unknown, seats: number): TwoRoomsSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { rounds, extras, seconds } = raw as Record<string, unknown>;
	if (typeof rounds !== 'number' || !Array.isArray(extras) || !Array.isArray(seconds)) return null;
	const known = new Set(extraCards(rules).map((card) => card.id));
	const picked = [...new Set(extras)].filter((id): id is string => known.has(id as string));
	const setup: TwoRoomsSetup = { rounds, extras: picked, seconds: seconds as number[] };
	return setupProblem(rules, seats, setup) ? null : setup;
}

export type RoomsParty = PartyRules<
	TwoRoomsSetup,
	TwoRoomsState,
	TwoRoomsAction,
	TwoRoomsSeatView,
	TwoRoomsTableView
>;

/** A game of two rooms as a party game, for the room server and the registry. */
export const roomsParty = (rules: RoomsRules): RoomsParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	parseSetup: (raw, seats) => parseSetup(rules, raw, seats),
	start: (setup, names, random) => start(rules, setup, names, random),
	parseAction,
	act: (state, by, action, _random, now) => act(rules, state, by, action, now),
	seatView: (state, seat) => seatView(rules, state, seat),
	tableView: (state, now) => tableView(rules, state, now),
	over: (state) => state.phase === 'done',
	waitingOn: (state) => waitingOn(rules, state),
	// Two real rooms, out of each other's hearing, until every card is shown.
	places: (state) => (state.phase === 'done' ? undefined : state.rooms)
});
