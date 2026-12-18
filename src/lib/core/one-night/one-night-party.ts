/**
 * One Night as moves a seat makes (Trevor, 2026-12-18: "Design for multiple options"). One
 * phone passed round and each player's own device play the same moves: on one phone the device
 * makes them for whoever holds it, and in a room the room server makes them for each phone
 * (core/party), sending every phone only what its seat may see. Every move is checked here, so
 * a phone can't make one its card doesn't allow.
 */
import type { Actor, PartyRules } from '../party/types.ts';
import { stoppedClock } from '../word-games/table.ts';
import { withClock } from './day-clock.ts';
import {
	centrePlaces,
	copy,
	finished,
	hunterShot,
	hunterTargets,
	isCentre,
	learnedBy,
	look,
	lookOf,
	move,
	moveOf,
	nightCards,
	ONE_NIGHT_MAX_PLAYERS,
	ONE_NIGHT_MIN_PLAYERS,
	ONE_NIGHT_ROLES,
	result,
	setupProblem,
	startOneNight,
	voted,
	wakesAs,
	type Card,
	type Learned,
	type OneNightGame,
	type OneNightPhase,
	type OneNightResult,
	type OneNightRole,
	type OneNightSetup
} from './one-night.ts';
import {
	clockView,
	fairVote,
	isPlaces,
	mostVoted,
	seatNames,
	type ClockView
} from './table-votes.ts';

/** A game's setup as the host sends it to the room: the players are whoever joined. */
export type OneNightTableSetup = Omit<OneNightSetup, 'players'>;

export type OneNightAction =
	/** The Doppelgänger copies another player's card. */
	| { type: 'copy'; seat: number }
	/** A swap (none to skip an optional one); it ends the seat's first round. */
	| { type: 'move'; places: number[] }
	/** The Seer's or a lone Werewolf's look; a lone Werewolf may look at none. */
	| { type: 'look'; places: number[] }
	/** The seat has finished this round of the night. */
	| { type: 'done' }
	/** Each player's own vote, for another player. */
	| { type: 'vote'; seat: number }
	/** The host records who got the most votes (one phone, or the table pointing by hand). */
	| { type: 'most'; seats: number[] }
	/** A dead Hunter takes someone with them. */
	| { type: 'shoot'; seat: number }
	/** The host starts or stops the day clock. */
	| { type: 'clock'; run: boolean };

const isSeat = (game: OneNightGame, seat: unknown): seat is number =>
	Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < game.players.length;

/** Still to choose before the first round can end: the Doppelgänger's copy, then any swap. */
function nightChoicePending(game: OneNightGame, seat: number): boolean {
	const choice = game.choices[seat] ?? {};
	if (game.dealt[seat].role === 'doppelganger' && choice.copy === undefined) return true;
	return !!moveOf(game, seat) && choice.move === undefined;
}

const lookPending = (game: OneNightGame, seat: number): boolean =>
	!!lookOf(game, seat) && game.choices[seat]?.look === undefined;

/** The seat finishes its round; the day's clock starts when the night ends. */
function finish(game: OneNightGame, seat: number, now: number): OneNightGame {
	const next = finished(game, seat);
	return next.phase === 'day' && game.phase !== 'day' ? withClock(next, true, now) : next;
}

/** The vote is in: the clock stops and the dead are known. */
function closeVote(game: OneNightGame, most: number[], now: number): OneNightGame {
	const stopped = game.clock ? { ...game, clock: stoppedClock(game.clock, now) } : game;
	return voted(stopped, most);
}

function validLook(game: OneNightGame, seat: number, places: number[]): boolean {
	const can = lookOf(game, seat);
	if (!can || new Set(places).size !== places.length) return false;
	if (places.length === 1 && can.seats.includes(places[0])) return true;
	if (places.length === 0) return can.seats.length === 0;
	return places.length === can.centre && places.every((p) => isCentre(game, p));
}

/** The game after `by` makes `action`, or why they may not. */
export function oneNightAct(
	game: OneNightGame,
	by: Actor,
	action: OneNightAction,
	now: number
): OneNightGame | string {
	if (action.type === 'clock') {
		if (by !== 'host') return 'host';
		if (game.phase !== 'day' || !game.clock) return 'phase';
		return withClock(game, action.run, now);
	}
	if (action.type === 'most') {
		if (by !== 'host') return 'host';
		if (game.phase !== 'day') return 'phase';
		const seats = [...new Set(action.seats)];
		if (!seats.every((s) => isSeat(game, s))) return 'target';
		return closeVote(game, seats, now);
	}
	if (by === 'host' || !isSeat(game, by)) return 'seat';
	const done = game.done[by];
	switch (action.type) {
		case 'copy': {
			if (game.phase !== 'night' || done) return 'phase';
			if (game.dealt[by].role !== 'doppelganger' || game.choices[by]?.copy !== undefined)
				return 'card';
			if (!isSeat(game, action.seat) || action.seat === by) return 'target';
			return copy(game, by, action.seat);
		}
		case 'move': {
			if (game.phase !== 'night' || done) return 'phase';
			if (game.dealt[by].role === 'doppelganger' && game.choices[by]?.copy === undefined)
				return 'card';
			const can = moveOf(game, by);
			if (!can || game.choices[by]?.move !== undefined) return 'card';
			const places = [...new Set(action.places)];
			const fits =
				places.length === action.places.length &&
				places.every((p) => can.places.includes(p)) &&
				(places.length === can.count || (can.optional && places.length === 0));
			if (!fits) return 'target';
			return finish(move(game, by, places), by, now);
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
			return finish(game, by, now);
		}
		case 'vote': {
			if (game.phase !== 'day') return 'phase';
			if (!fairVote(game.players.length, by, action.seat)) return 'target';
			const votes = (game.votes ?? game.players.map(() => null)).map((v, s) =>
				s === by ? action.seat : v
			);
			const most = mostVoted(votes, true);
			const next = { ...game, votes };
			return most ? closeVote(next, most, now) : next;
		}
		case 'shoot': {
			if (game.phase !== 'hunter' || game.hunters?.[0] !== by) return 'phase';
			if (action.seat === by || !hunterTargets(game).includes(action.seat)) return 'target';
			return hunterShot(game, action.seat);
		}
	}
}

/** What one seat may see: their own card, their own choices, and what their role learned. */
export interface OneNightSeatView {
	seat: number;
	/** The card they were dealt. */
	card: OneNightRole;
	/** The role they act as: the Doppelgänger as what it copied. */
	role: OneNightRole;
	/** Whose card the Doppelgänger copied. */
	copied?: number;
	/** Finished this round of the night. */
	done: boolean;
	/** The Doppelgänger still to copy: whose card they may. */
	copy?: number[];
	/** A swap still to make. */
	move?: { places: number[]; count: number; optional: boolean };
	/** A look still to make. */
	look?: { seats: number[]; centre: number };
	/** What their role learned, from the second round on. */
	learned?: Learned[];
	/** Whom they voted for. */
	vote?: number;
	/** A dead Hunter's turn: whom they may take with them. */
	shoot?: number[];
}

export function oneNightSeatView(game: OneNightGame, seat: number): OneNightSeatView {
	const choice = game.choices[seat] ?? {};
	const card = game.dealt[seat].role;
	const done = game.done[seat] ?? false;
	const view: OneNightSeatView = { seat, card, role: wakesAs(game, seat), done };
	if (choice.copy !== undefined) view.copied = choice.copy;
	if (game.phase === 'night' && !done) {
		if (card === 'doppelganger' && choice.copy === undefined)
			view.copy = game.players.flatMap((_, s) => (s === seat ? [] : [s]));
		else if (choice.move === undefined) {
			const can = moveOf(game, seat);
			if (can) view.move = can;
		}
	}
	if (game.phase !== 'night') view.learned = learnedBy(game, seat);
	if (game.phase === 'learn' && !done && lookPending(game, seat)) {
		const can = lookOf(game, seat);
		if (can) view.look = can;
	}
	const vote = game.votes?.[seat];
	if (vote !== undefined && vote !== null) view.vote = vote;
	if (game.phase === 'hunter' && game.hunters?.[0] === seat)
		view.shoot = hunterTargets(game).filter((s) => s !== seat);
	return view;
}

/** What every player sees: the table, the cards in play, and every card once it is over. */
export interface OneNightTableView {
	players: string[];
	phase: OneNightPhase;
	/** The cards in the game, in role order: never where they lie. */
	deck: OneNightRole[];
	/** Places past the players' are the centre's. */
	centre: number[];
	/** How many players have finished this round of the night. */
	ready: number;
	clock?: ClockView;
	/** Who has voted, never for whom, until the vote is in. */
	voted: boolean[];
	/** The dead Hunter who chooses now. */
	hunter?: number;
	/** Once it is over: who died, every card as dealt and at dawn, the votes, who won. */
	end?: {
		dead: number[];
		dealt: Card[];
		dawn: Card[];
		votes?: (number | null)[];
		result: OneNightResult;
	};
}

export function oneNightTableView(game: OneNightGame, now: number): OneNightTableView {
	const order = (r: OneNightRole) => ONE_NIGHT_ROLES.indexOf(r);
	const view: OneNightTableView = {
		players: game.players,
		phase: game.phase,
		deck: game.dealt.map((c) => c.role).sort((a, b) => order(a) - order(b)),
		centre: centrePlaces(game),
		ready: game.phase === 'night' || game.phase === 'learn' ? game.done.filter(Boolean).length : 0,
		voted: game.players.map((_, s) => (game.votes?.[s] ?? null) !== null)
	};
	const clock = clockView(game.clock, now);
	if (clock) view.clock = clock;
	if (game.phase === 'hunter' && game.hunters?.length) view.hunter = game.hunters[0];
	if (game.phase === 'done') {
		view.end = {
			dead: game.dead ?? [],
			dealt: game.dealt,
			dawn: nightCards(game).dawn,
			result: result(game)
		};
		if (game.votes) view.end.votes = game.votes;
	}
	return view;
}

/**
 * The seats the game waits on: voters and a dead Hunter. Who is still choosing in the night
 * stays hidden, as with eyes closed; the table sees only how many are ready.
 */
export function oneNightWaitingOn(game: OneNightGame): number[] {
	if (game.phase === 'day')
		return game.players.flatMap((_, s) => ((game.votes?.[s] ?? null) === null ? [s] : []));
	if (game.phase === 'hunter' && game.hunters?.length) return [game.hunters[0]];
	return [];
}

const MOST_PLACES = ONE_NIGHT_MAX_PLAYERS + 3;

export function parseOneNightAction(raw: unknown): OneNightAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'done':
			return { type: 'done' };
		case 'copy':
		case 'vote':
		case 'shoot':
			return Number.isInteger(a.seat) ? { type: a.type, seat: a.seat as number } : null;
		case 'move':
		case 'look':
			return isPlaces(a.places, 2) ? { type: a.type, places: a.places } : null;
		case 'most':
			return isPlaces(a.seats, MOST_PLACES) ? { type: 'most', seats: a.seats } : null;
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		default:
			return null;
	}
}

/** The host's setup, checked for `seats` players; none when it can't start. */
export function parseOneNightSetup(raw: unknown, seats: number): OneNightTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { cards: rawCards, clockSeconds } = raw as Record<string, unknown>;
	if (typeof rawCards !== 'object' || rawCards === null) return null;
	if (clockSeconds !== undefined && !Number.isInteger(clockSeconds)) return null;
	const cards: OneNightSetup['cards'] = {};
	for (const role of ONE_NIGHT_ROLES) {
		const n = (rawCards as Record<string, unknown>)[role];
		if (n === undefined) continue;
		if (!Number.isInteger(n) || (n as number) < 0) return null;
		if (n) cards[role] = n as number;
	}
	const setup: OneNightTableSetup = { cards, clockSeconds: clockSeconds as number | undefined };
	const players = Array.from({ length: seats }, (_, s) => String(s + 1));
	return setupProblem({ ...setup, players }) ? null : setup;
}

/** One Night as a party game, for the room server and the registry. */
export const ONE_NIGHT_PARTY: PartyRules<
	OneNightTableSetup,
	OneNightGame,
	OneNightAction,
	OneNightSeatView,
	OneNightTableView
> = {
	kind: 'one-night',
	minPlayers: ONE_NIGHT_MIN_PLAYERS,
	maxPlayers: ONE_NIGHT_MAX_PLAYERS,
	parseSetup: parseOneNightSetup,
	start: (setup, names, random) => startOneNight({ ...setup, players: seatNames(names) }, random),
	parseAction: parseOneNightAction,
	act: (game, by, action, _random, now) => oneNightAct(game, by, action, now),
	seatView: (game, seat) => oneNightSeatView(game, seat),
	tableView: (game, now) => oneNightTableView(game, now),
	waitingOn: (game) => oneNightWaitingOn(game)
};
