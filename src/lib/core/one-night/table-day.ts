/**
 * The day every one night game shares, as moves: a seat finishing its round starts the day clock
 * once the night is over, each player's own device votes, the host starts and stops the clock and
 * records who got the most votes, and someone voted out may take another with them. Cards and
 * dice bring what a finished round and a closed vote do to them.
 */
import type { Actor } from '../party/types.ts';
import { stoppedClock } from '../word-games/table.ts';
import { withClock } from './day-clock.ts';
import {
	rulesOf,
	seatsOf,
	takeTargets,
	type NightGame,
	type NightPhase,
	type RoleAt
} from './night.ts';
import { clockView, fairVote, isPlaces, mostVoted, type ClockView } from './table-votes.ts';

export type DayAction =
	/** Each player's own vote, for another player. */
	| { type: 'vote'; seat: number }
	/** The host records who got the most votes (one phone, or the table pointing by hand). */
	| { type: 'most'; seats: number[] }
	/** Someone voted out takes another with them. */
	| { type: 'take'; seat: number }
	/** The host starts or stops the day clock. */
	| { type: 'clock'; run: boolean };

export interface DayRules<G> {
	/** The game once `seat` has finished its round. */
	finished: (game: G, seat: number) => G;
	/** The game once the vote is in. */
	voted: (game: G, most: readonly number[]) => G;
	/** The game once someone voted out has taken `target` with them. */
	took: (game: G, target: number) => G;
}

const DAY_ACTIONS: readonly string[] = ['vote', 'most', 'take', 'clock'];
export const isDayAction = <A extends { type: string }>(
	action: A | DayAction
): action is DayAction => DAY_ACTIONS.includes(action.type);

/** A day move as a device sent it, checked for shape only; `players` is the most a table has. */
export function parseDayAction(a: Record<string, unknown>, players: number): DayAction | null {
	switch (a.type) {
		case 'vote':
		case 'take':
			return Number.isInteger(a.seat) ? { type: a.type, seat: a.seat as number } : null;
		case 'most':
			return isPlaces(a.seats, players) ? { type: 'most', seats: a.seats } : null;
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		default:
			return null;
	}
}

export const isSeat = (game: NightGame, seat: unknown): seat is number =>
	Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < game.players.length;

export function tableDay<G extends NightGame>(rules: DayRules<G>) {
	/** The vote is in: the clock stops and the game goes on as `voted` says. */
	function closeVote(game: G, most: number[], now: number): G {
		const stopped = game.clock ? { ...game, clock: stoppedClock(game.clock, now) } : game;
		return rules.voted(stopped, most);
	}

	/** A host's day move, or why it may not be made. */
	function host(game: G, action: DayAction, now: number): G | string {
		if (game.phase !== 'day') return 'phase';
		if (action.type === 'clock') return game.clock ? withClock(game, action.run, now) : 'phase';
		if (action.type !== 'most') return 'seat';
		const seats = [...new Set(action.seats)];
		// No one, only where a vote can end with no one voted out.
		if (!seats.length && leastVotes(game) < 2) return 'target';
		return seats.every((s) => isSeat(game, s)) ? closeVote(game, seats, now) : 'target';
	}

	return {
		/** The seat finishes its round; the day's clock starts when the night ends. */
		finish(game: G, seat: number, now: number): G {
			const next = rules.finished(game, seat);
			return next.phase === 'day' && game.phase !== 'day' ? withClock(next, true, now) : next;
		},

		/** The game after `by` makes a day move, or why they may not. */
		act(game: G, by: Actor, action: DayAction, now: number): G | string {
			if (action.type === 'clock' || action.type === 'most')
				return by === 'host' ? host(game, action, now) : 'host';
			if (by === 'host' || !isSeat(game, by)) return 'seat';
			if (action.type === 'take') {
				if (game.phase !== 'takes' || game.takers?.[0] !== by) return 'phase';
				if (action.seat === by || !takeTargets(game).includes(action.seat)) return 'target';
				return rules.took(game, action.seat);
			}
			// Seat `by`'s own vote; the vote closes once every seat has voted.
			if (game.phase !== 'day') return 'phase';
			if (!fairVote(game.players.length, by, action.seat)) return 'target';
			const votes = seatsOf(game).map((s) => (s === by ? action.seat : (game.votes?.[s] ?? null)));
			const most = mostVoted(votes, leastVotes(game));
			const next = { ...game, votes };
			return most ? closeVote(next, most, now) : next;
		}
	};
}

const leastVotes = (game: NightGame): number => rulesOf(game).vote.least;

/** What every player sees of any one night game: the table, and how far it has got. */
export interface NightTableView {
	players: string[];
	phase: NightPhase;
	/** How many players have finished this round of the night. */
	ready: number;
	clock?: ClockView;
	/** Who has voted, never for whom, until the vote is in. */
	voted: boolean[];
	/** Whoever was voted out and now says whom they take with them, and the role that lets them. */
	taker?: { seat: number; role: string };
}

/** `roleAt`: the role a seat ends the night with. */
export function nightTableView(game: NightGame, now: number, roleAt: RoleAt): NightTableView {
	const view: NightTableView = {
		players: game.players,
		phase: game.phase,
		ready: game.phase === 'night' || game.phase === 'learn' ? game.done.filter(Boolean).length : 0,
		voted: seatsOf(game).map((s) => (game.votes?.[s] ?? null) !== null)
	};
	const clock = clockView(game.clock, now);
	if (clock) view.clock = clock;
	const taker = game.phase === 'takes' ? game.takers?.[0] : undefined;
	if (taker !== undefined) view.taker = { seat: taker, role: roleAt(taker) };
	return view;
}

/** What a seat sees of its own day: whom it voted for, and whom it may take with it. */
export interface DaySeatView {
	vote?: number;
	/** Voted out, its turn to say whom it takes with it: whom it may. */
	take?: number[];
}

export function daySeatView(game: NightGame, seat: number): DaySeatView {
	const view: DaySeatView = {};
	const vote = game.votes?.[seat];
	if (vote !== undefined && vote !== null) view.vote = vote;
	if (game.phase === 'takes' && game.takers?.[0] === seat)
		view.take = takeTargets(game).filter((s) => s !== seat);
	return view;
}

/**
 * The seats the game waits on: voters, and whoever takes someone with them. Who is still
 * choosing in the night stays hidden, as with eyes closed; the table sees only how many are ready.
 */
export function nightWaitingOn(game: NightGame): number[] {
	if (game.phase === 'day') return seatsOf(game).filter((s) => (game.votes?.[s] ?? null) === null);
	return game.phase === 'takes' ? (game.takers ?? []).slice(0, 1) : [];
}
