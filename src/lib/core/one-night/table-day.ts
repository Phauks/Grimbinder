/**
 * The day both One Night games share (One Night, Cheese Thief), as moves: a seat finishing its
 * round starts the day clock once the night is over, each player's own device votes, and the
 * host starts and stops the clock and records who got the most votes. Each game brings what a
 * finished round and a closed vote do to it.
 */
import type { Actor } from '../party/types.ts';
import { stoppedClock, type RoundClock } from '../word-games/table.ts';
import { withClock } from './day-clock.ts';
import { fairVote, mostVoted } from './table-votes.ts';

interface DayGame {
	phase: string;
	players: readonly unknown[];
	clock?: RoundClock;
	votes?: (number | null)[];
}

/** The host's day moves: starting or stopping the clock, and who got the most votes. */
export type HostDayAction = { type: 'clock'; run: boolean } | { type: 'most'; seats: number[] };

export interface DayRules<G> {
	/** The game once `seat` has finished its round. */
	finished: (game: G, seat: number) => G;
	/** The game once the vote is in. */
	voted: (game: G, most: readonly number[]) => G;
	/**
	 * One Night's rule: no one dies when no player got more than one vote, so the host may also
	 * record no one. Without it every tied seat is shown (Cheese Thief).
	 */
	noOne: boolean;
}

export function tableDay<G extends DayGame>(rules: DayRules<G>) {
	const isSeat = (game: G, seat: unknown): seat is number =>
		Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < game.players.length;

	/** The vote is in: the clock stops and the game goes on as `voted` says. */
	function closeVote(game: G, most: number[], now: number): G {
		const stopped = game.clock ? { ...game, clock: stoppedClock(game.clock, now) } : game;
		return rules.voted(stopped, most);
	}

	return {
		isSeat,

		/** The seat finishes its round; the day's clock starts when the night ends. */
		finish(game: G, seat: number, now: number): G {
			const next = rules.finished(game, seat);
			return next.phase === 'day' && game.phase !== 'day' ? withClock(next, true, now) : next;
		},

		/** A host's day move, or why it may not be made. */
		host(game: G, by: Actor, action: HostDayAction, now: number): G | string {
			if (by !== 'host') return 'host';
			if (action.type === 'clock') {
				if (game.phase !== 'day' || !game.clock) return 'phase';
				return withClock(game, action.run, now);
			}
			if (game.phase !== 'day') return 'phase';
			const seats = [...new Set(action.seats)];
			if ((!rules.noOne && !seats.length) || !seats.every((s) => isSeat(game, s))) return 'target';
			return closeVote(game, seats, now);
		},

		/** Seat `by`'s own vote for `seat`; the vote closes once every seat has voted. */
		vote(game: G, by: number, seat: number, now: number): G | string {
			if (game.phase !== 'day') return 'phase';
			if (!fairVote(game.players.length, by, seat)) return 'target';
			const votes = (game.votes ?? game.players.map(() => null)).map((v, s) =>
				s === by ? seat : v
			);
			const most = mostVoted(votes, rules.noOne);
			const next = { ...game, votes };
			return most ? closeVote(next, most, now) : next;
		}
	};
}
