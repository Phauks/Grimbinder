/**
 * Two Rooms and a Boom (Trevor, 2026-12-18: option A, "Each player's phone"): the players are
 * split between two rooms; each round the rooms' leaders send hostages to the other room, and
 * when the last round ends the Red team wins if the Bomber is in the President's room. The
 * cards and the rounds are data (cards.json, rounds.json); this is how a game moves on. It runs
 * as a party game (core/party), so the room server holds the deal and each phone sees its own
 * card only.
 */
import cardsData from './cards.json' with { type: 'json' };
import roundsData from './rounds.json' with { type: 'json' };
import type { Actor, PartyRules, Random } from '#lib/core/party/types.ts';

export const MIN_PLAYERS = 6;
export const MAX_PLAYERS = 30;
/** Past this many players a game may have five rounds, and players may show only a colour. */
export const SMALL_TABLE = 10;

export type Team = 'blue' | 'red' | 'grey';
export type Prediction = 'blue' | 'red' | 'none';
/** The two rooms, 0 and 1 (shown as Room 1 and Room 2). */
export type RoomIndex = 0 | 1;

export type WinRule =
	| { kind: 'team' }
	/** Says which team wins before the cards are shown (the Gambler). */
	| { kind: 'predict' }
	/** Ends in the room of the player holding `card`. */
	| { kind: 'with'; card: string }
	/** Ends in the other room from the player holding `card`. */
	| { kind: 'away'; card: string };

export interface Card {
	id: string;
	team: Team;
	win: WinRule;
	/** Dealt by the basic game itself, never picked as an extra. */
	core?: boolean;
}

export const CARDS: readonly Card[] = cardsData.cards as Card[];
const card = (id: string): Card | undefined => CARDS.find((c) => c.id === id);
/** The cards a host may add, beyond the basic game's. */
export const EXTRA_CARDS: readonly Card[] = CARDS.filter((c) => !c.core);

export interface TwoRoomsSetup {
	/** How many rounds: three, or five past ten players. */
	rounds: 3 | 5;
	/** The extra cards dealt, each once. */
	extras: string[];
	/** Each round's length in seconds, as the host sets it (`defaultSeconds` to start from). */
	seconds: number[];
}

/** The shortest and longest round a host may set, in seconds. */
export const ROUND_SECONDS = { min: 10, max: 3600 } as const;

export type Phase =
	/** Cards dealt and rooms told; the host starts the first round. */
	| 'ready'
	/** The clock runs; leaders are chosen and changed. */
	| 'round'
	/** Time is up: each leader picks hostages. */
	| 'pick'
	/** Both rooms picked: the leaders meet and send them over. */
	| 'swap'
	/** The last swap is done: the Gambler and the like answer before the cards are shown. */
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
	/** Each seat's answer, for cards that predict. */
	predictions: (Prediction | null)[];
}

export type TwoRoomsAction =
	| { type: 'begin' }
	| { type: 'appoint'; seat: number }
	| { type: 'point'; seat: number | null }
	| { type: 'time-up' }
	| { type: 'hostages'; seats: number[] }
	| { type: 'send' }
	| { type: 'predict'; team: Prediction };

/** The deck for `players` players: the extras, then President and Bomber, the teams, and a Gambler for an odd count. */
export function deck(players: number, extras: readonly string[]): string[] {
	const rest = players - extras.length;
	const gambler = rest % 2 === 1 ? ['gambler'] : [];
	const each = (rest - gambler.length - 2) / 2;
	return [
		'president',
		'bomber',
		...Array<string>(each).fill('blue'),
		...Array<string>(each).fill('red'),
		...gambler,
		...extras
	];
}

/** Whether `players` players may play `rounds` rounds. */
export const roundsAllowed = (players: number, rounds: number): boolean =>
	rounds === 3 || (rounds === 5 && players >= roundsData.five.from);

const roundsTable = (rounds: 3 | 5) => (rounds === 5 ? roundsData.five : roundsData.three);

/** The rulebook's round lengths in seconds, which the host may change. */
export const defaultSeconds = (rounds: 3 | 5): number[] =>
	roundsTable(rounds).minutes.map((m) => m * 60);

/** Each round's hostages per room for `players` players. */
export function hostagePlan(players: number, rounds: 3 | 5): number[] {
	const table = roundsTable(rounds);
	const row = [...table.hostages].reverse().find((r) => players >= r.from) ?? table.hostages[0];
	return [...row.each];
}

const roundLengthFits = (seconds: unknown): boolean =>
	Number.isInteger(seconds) &&
	(seconds as number) >= ROUND_SECONDS.min &&
	(seconds as number) <= ROUND_SECONDS.max;

/** What keeps a setup from starting, or none. */
export function setupProblem(
	players: number,
	setup: TwoRoomsSetup
): 'players' | 'rounds' | 'clock' | 'extras' | undefined {
	if (players < MIN_PLAYERS || players > MAX_PLAYERS) return 'players';
	if (!roundsAllowed(players, setup.rounds)) return 'rounds';
	if (setup.seconds.length !== setup.rounds || !setup.seconds.every(roundLengthFits))
		return 'clock';
	// President, Bomber and one of each team stay, whatever is added.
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
	setup: TwoRoomsSetup,
	names: readonly string[],
	random: Random
): TwoRoomsState {
	const cards = shuffle(deck(names.length, setup.extras), random);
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
		hostages: hostagePlan(names.length, setup.rounds),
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
const predictors = (state: TwoRoomsState): number[] =>
	state.cards.flatMap((id, seat) => (card(id)?.win.kind === 'predict' ? [seat] : []));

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
function swap(state: TwoRoomsState, now: number): TwoRoomsState {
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
	return { ...base, phase: predictors(state).length ? 'predict' : 'done', clock: { left: 0 } };
}

/** The game after `by` acts, or why it may not. */
export function act(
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
			return sent[0] && sent[1] ? swap({ ...state, sent }, now) : { ...state, sent };
		}
		case 'predict': {
			if (state.phase !== 'predict') return 'phase';
			if (!predictors(state).includes(by)) return 'card';
			if (state.predictions[by] !== null) return 'answered';
			const predictions = state.predictions.map((p, seat) => (seat === by ? action.team : p));
			const next = { ...state, predictions };
			return predictors(next).every((s) => next.predictions[s] !== null)
				? { ...next, phase: 'done' }
				: next;
		}
	}
}

/** The team that won: Red when the Bomber ends in the President's room. */
export function winningTeam(state: TwoRoomsState): 'blue' | 'red' {
	const president = state.cards.indexOf('president');
	const bomber = state.cards.indexOf('bomber');
	return state.rooms[president] === state.rooms[bomber] ? 'red' : 'blue';
}

/** Whether each seat won, once the game is done. */
export function results(state: TwoRoomsState): boolean[] {
	const winner = winningTeam(state);
	const roomOf = (id: string) => state.rooms[state.cards.indexOf(id)];
	return state.cards.map((id, seat) => {
		const c = card(id);
		if (!c) return false;
		switch (c.win.kind) {
			case 'team':
				return c.team === winner;
			case 'predict':
				return state.predictions[seat] === winner;
			case 'with':
				return roomOf(c.win.card) === state.rooms[seat];
			case 'away':
				return roomOf(c.win.card) !== undefined && roomOf(c.win.card) !== state.rooms[seat];
		}
	});
}

/** What one seat sees: their card and room, their room's hostages, and every card at the end. */
export interface TwoRoomsSeatView {
	seat: number;
	card: string;
	team: Team;
	room: RoomIndex;
	/** Their room's hostages, once its leader picked them. */
	picks?: number[];
	/** Their own answer, where their card predicts. */
	prediction?: Prediction;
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
	/** Players may show only their colour: more than ten at the table (the rulebook). */
	colourShare: boolean;
	/** At the end: every card, every answer, who won. */
	cards?: string[];
	predictions?: (Prediction | null)[];
	winner?: 'blue' | 'red';
	won?: boolean[];
}

export function seatView(state: TwoRoomsState, seat: number): TwoRoomsSeatView {
	const id = state.cards[seat];
	const room = state.rooms[seat];
	const view: TwoRoomsSeatView = {
		seat,
		card: id,
		team: card(id)?.team ?? 'grey',
		room,
		predicts: state.phase === 'predict' && predictors(state).includes(seat)
	};
	const picks = state.picks[room];
	if (picks) view.picks = picks;
	const prediction = state.predictions[seat];
	if (prediction) view.prediction = prediction;
	return view;
}

export function tableView(state: TwoRoomsState, now: number): TwoRoomsTableView {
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
		colourShare: state.names.length > SMALL_TABLE
	};
	if (state.phase === 'swap' && state.picks[0] && state.picks[1])
		view.picks = [state.picks[0], state.picks[1]];
	if (state.phase === 'done') {
		view.cards = state.cards;
		view.predictions = state.predictions;
		view.winner = winningTeam(state);
		view.won = results(state);
	}
	return view;
}

/** The seats the game waits on: leaders to pick or send, cards to predict. */
export function waitingOn(state: TwoRoomsState): number[] {
	const leaders = ([0, 1] as const).flatMap((room) => {
		const leader = state.leaders[room];
		if (leader === null) return [];
		if (state.phase === 'pick' && !state.picks[room]) return [leader];
		if (state.phase === 'swap' && !state.sent[room]) return [leader];
		return [];
	});
	if (state.phase === 'predict')
		return predictors(state).filter((seat) => state.predictions[seat] === null);
	return leaders;
}

const isSeatList = (v: unknown): v is number[] =>
	Array.isArray(v) && v.length <= MAX_PLAYERS && v.every((s) => Number.isInteger(s));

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
			return a.team === 'blue' || a.team === 'red' || a.team === 'none'
				? { type: 'predict', team: a.team }
				: null;
		default:
			return null;
	}
}

export function parseSetup(raw: unknown, seats: number): TwoRoomsSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { rounds, extras, seconds } = raw as Record<string, unknown>;
	if (rounds !== 3 && rounds !== 5) return null;
	if (!Array.isArray(extras) || !Array.isArray(seconds)) return null;
	const known = new Set(EXTRA_CARDS.map((c) => c.id));
	const picked = [...new Set(extras)].filter((id): id is string => known.has(id as string));
	const setup: TwoRoomsSetup = { rounds, extras: picked, seconds: seconds as number[] };
	return setupProblem(seats, setup) ? null : setup;
}

/** Two Rooms and a Boom as a party game, for the room server and the registry. */
export const TWO_ROOMS: PartyRules<
	TwoRoomsSetup,
	TwoRoomsState,
	TwoRoomsAction,
	TwoRoomsSeatView,
	TwoRoomsTableView
> = {
	kind: 'two-rooms',
	minPlayers: MIN_PLAYERS,
	maxPlayers: MAX_PLAYERS,
	parseSetup,
	start: (setup, names, random) => start(setup, names, random),
	parseAction,
	act: (state, by, action, _random, now) => act(state, by, action, now),
	seatView: (state, seat) => seatView(state, seat),
	tableView: (state, now) => tableView(state, now),
	waitingOn: (state) => waitingOn(state),
	// Two real rooms, out of each other's hearing, until every card is shown.
	places: (state) => (state.phase === 'done' ? undefined : state.rooms)
};
