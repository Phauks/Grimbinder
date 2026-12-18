/**
 * Cheese Thief as moves a seat makes, like One Night's (one-night-party.ts): one phone passed
 * round makes them for whoever holds it, and the room server for each player's own device
 * (core/party), sending every phone only what its seat may see.
 */
import type { Actor, PartyRules } from '../party/types.ts';
import { stoppedClock } from '../word-games/table.ts';
import {
	canPeek,
	CHEESE_MAX_PLAYERS,
	CHEESE_MIN_PLAYERS,
	chooseFollowers,
	chooseHour,
	choosesHour,
	finished,
	followerChoice,
	followers,
	learnedBy,
	needsChoice,
	peekAt,
	peekTargets,
	result,
	setupProblem,
	startCheese,
	thiefSeat,
	voted,
	wakeHours,
	type CheeseGame,
	type CheeseLearned,
	type CheesePhase,
	type CheeseResult,
	type CheeseRole,
	type CheeseSetup
} from './cheese-thief.ts';
import { withClock } from './day-clock.ts';
import {
	clockView,
	fairVote,
	isPlaces,
	mostVoted,
	seatNames,
	type ClockView
} from './table-votes.ts';

export type CheeseTableSetup = Omit<CheeseSetup, 'players'>;

export type CheeseAction =
	/**
	 * The first round's choices, which end it: the hour a Sleepyhead with two dice wakes, the
	 * Thief's Followers, a lone Sleepyhead's peek (none to skip it).
	 */
	| { type: 'night'; hour?: number; followers?: number[]; peek?: number }
	/** The seat has read what they saw (the second round). */
	| { type: 'done' }
	| { type: 'vote'; seat: number }
	/** The host records who got the most votes (one phone, or the table pointing by hand). */
	| { type: 'most'; seats: number[] }
	| { type: 'clock'; run: boolean };

const isSeat = (game: CheeseGame, seat: unknown): seat is number =>
	Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < game.players.length;

function finish(game: CheeseGame, seat: number, now: number): CheeseGame {
	const next = finished(game, seat);
	return next.phase === 'day' && game.phase !== 'day' ? withClock(next, true, now) : next;
}

function closeVote(game: CheeseGame, most: number[], now: number): CheeseGame {
	const stopped = game.clock ? { ...game, clock: stoppedClock(game.clock, now) } : game;
	return voted(stopped, most);
}

/** The first round's choices as `seat` may make them, or why not. */
function nightChoices(
	game: CheeseGame,
	seat: number,
	action: Extract<CheeseAction, { type: 'night' }>
): CheeseGame | string {
	let next = game;
	if (choosesHour(game, seat)) {
		if (action.hour === undefined || !game.dice[seat].includes(action.hour)) return 'hour';
		next = chooseHour(next, seat, action.hour);
	} else if (action.hour !== undefined) return 'hour';
	const picking = seat === thiefSeat(game) ? followerChoice(game) : undefined;
	if (picking) {
		const seats = [...new Set(action.followers ?? [])];
		if (
			seats.length !== picking.count ||
			seats.length !== action.followers?.length ||
			!seats.every((s) => picking.seats.includes(s))
		)
			return 'followers';
		next = chooseFollowers(next, seats);
	} else if (action.followers?.length) return 'followers';
	if (action.peek !== undefined) {
		if (!canPeek(next, seat) || !peekTargets(next, seat).includes(action.peek)) return 'peek';
		next = peekAt(next, seat, action.peek);
	}
	return needsChoice(next, seat) ? 'choice' : next;
}

export function cheeseAct(
	game: CheeseGame,
	by: Actor,
	action: CheeseAction,
	now: number
): CheeseGame | string {
	if (action.type === 'clock') {
		if (by !== 'host') return 'host';
		if (game.phase !== 'day' || !game.clock) return 'phase';
		return withClock(game, action.run, now);
	}
	if (action.type === 'most') {
		if (by !== 'host') return 'host';
		if (game.phase !== 'day') return 'phase';
		const seats = [...new Set(action.seats)];
		if (!seats.length || !seats.every((s) => isSeat(game, s))) return 'target';
		return closeVote(game, seats, now);
	}
	if (by === 'host' || !isSeat(game, by)) return 'seat';
	const done = game.done[by];
	switch (action.type) {
		case 'night': {
			if (game.phase !== 'night' || done) return 'phase';
			const next = nightChoices(game, by, action);
			return typeof next === 'string' ? next : finish(next, by, now);
		}
		case 'done': {
			if (game.phase !== 'learn' || done) return 'phase';
			return finish(game, by, now);
		}
		case 'vote': {
			if (game.phase !== 'day') return 'phase';
			if (!fairVote(game.players.length, by, action.seat)) return 'target';
			const votes = (game.votes ?? game.players.map(() => null)).map((v, s) =>
				s === by ? action.seat : v
			);
			const most = mostVoted(votes, false);
			const next = { ...game, votes };
			return most ? closeVote(next, most, now) : next;
		}
	}
}

/** What one seat may see: their role and dice, their own choices, and what they saw. */
export interface CheeseSeatView {
	seat: number;
	role: CheeseRole;
	dice: number[];
	done: boolean;
	/** The hours they wake at, once known. */
	hours: number[];
	/** A Sleepyhead with two dice still to choose their hour. */
	chooseHour?: number[];
	/** The Thief still to choose Followers. */
	followers?: { seats: number[]; count: number };
	/** A lone Sleepyhead who may peek, at whom. */
	peek?: number[];
	/** What they saw, from the second round on. */
	learned?: CheeseLearned[];
	vote?: number;
}

export function cheeseSeatView(game: CheeseGame, seat: number): CheeseSeatView {
	const done = game.done[seat] ?? false;
	const view: CheeseSeatView = {
		seat,
		role: game.roles[seat],
		dice: game.dice[seat],
		done,
		hours: wakeHours(game, seat)
	};
	if (game.phase === 'night' && !done) {
		if (choosesHour(game, seat)) view.chooseHour = [...new Set(game.dice[seat])];
		const picking = seat === thiefSeat(game) ? followerChoice(game) : undefined;
		if (picking) view.followers = picking;
		if (canPeek(game, seat)) view.peek = peekTargets(game, seat);
	}
	if (game.phase !== 'night') view.learned = learnedBy(game, seat);
	const vote = game.votes?.[seat];
	if (vote !== undefined && vote !== null) view.vote = vote;
	return view;
}

export interface CheeseTableView {
	players: string[];
	phase: CheesePhase;
	/** Each player rolls two dice (the 4-player game). */
	twoDice: boolean;
	ready: number;
	clock?: ClockView;
	voted: boolean[];
	/** Once it is over: everyone tied for the most votes, every role and die, who won. */
	end?: {
		most: number[];
		roles: CheeseRole[];
		dice: number[][];
		followers: number[];
		votes?: (number | null)[];
		result: CheeseResult;
	};
}

export function cheeseTableView(game: CheeseGame, now: number): CheeseTableView {
	const view: CheeseTableView = {
		players: game.players,
		phase: game.phase,
		twoDice: game.dice.some((d) => d.length > 1),
		ready: game.phase === 'night' || game.phase === 'learn' ? game.done.filter(Boolean).length : 0,
		voted: game.players.map((_, s) => (game.votes?.[s] ?? null) !== null)
	};
	const clock = clockView(game.clock, now);
	if (clock) view.clock = clock;
	if (game.phase === 'done') {
		view.end = {
			most: game.most ?? [],
			roles: game.roles,
			dice: game.dice,
			followers: followers(game),
			result: result(game)
		};
		if (game.votes) view.end.votes = game.votes;
	}
	return view;
}

/** Voters; who is still choosing in the night stays hidden, as with eyes closed. */
export function cheeseWaitingOn(game: CheeseGame): number[] {
	if (game.phase !== 'day') return [];
	return game.players.flatMap((_, s) => ((game.votes?.[s] ?? null) === null ? [s] : []));
}

export function parseCheeseAction(raw: unknown): CheeseAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'done':
			return { type: 'done' };
		case 'night': {
			const action: CheeseAction = { type: 'night' };
			if (a.hour !== undefined) {
				if (!Number.isInteger(a.hour)) return null;
				action.hour = a.hour as number;
			}
			if (a.peek !== undefined) {
				if (!Number.isInteger(a.peek)) return null;
				action.peek = a.peek as number;
			}
			if (a.followers !== undefined) {
				if (!isPlaces(a.followers, 2)) return null;
				action.followers = a.followers;
			}
			return action;
		}
		case 'vote':
			return Number.isInteger(a.seat) ? { type: 'vote', seat: a.seat as number } : null;
		case 'most':
			return isPlaces(a.seats, CHEESE_MAX_PLAYERS) ? { type: 'most', seats: a.seats } : null;
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		default:
			return null;
	}
}

export function parseCheeseSetup(raw: unknown, seats: number): CheeseTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { fallMouse, clockSeconds } = raw as Record<string, unknown>;
	if (typeof fallMouse !== 'boolean') return null;
	if (clockSeconds !== undefined && !Number.isInteger(clockSeconds)) return null;
	const setup: CheeseTableSetup = { fallMouse, clockSeconds: clockSeconds as number | undefined };
	const players = Array.from({ length: seats }, (_, s) => String(s + 1));
	return setupProblem({ ...setup, players }) ? null : setup;
}

/** Cheese Thief as a party game, for the room server and the registry. */
export const CHEESE_PARTY: PartyRules<
	CheeseTableSetup,
	CheeseGame,
	CheeseAction,
	CheeseSeatView,
	CheeseTableView
> = {
	kind: 'cheese-thief',
	minPlayers: CHEESE_MIN_PLAYERS,
	maxPlayers: CHEESE_MAX_PLAYERS,
	parseSetup: parseCheeseSetup,
	start: (setup, names, random) => startCheese({ ...setup, players: seatNames(names) }, random),
	parseAction: parseCheeseAction,
	act: (game, by, action, _random, now) => cheeseAct(game, by, action, now),
	seatView: (game, seat) => cheeseSeatView(game, seat),
	tableView: (game, now) => cheeseTableView(game, now),
	waitingOn: (game) => cheeseWaitingOn(game)
};
