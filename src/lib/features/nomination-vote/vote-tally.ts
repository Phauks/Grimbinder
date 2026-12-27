/**
 * What the sign beside a vote's clock says (Trevor, 2026-12-27, of "4 of 3": "you had 8 players,
 * you said out of 3 which was correct for on the block, but not total alive or in the game"): how
 * many votes are needed, or how many beat who is on the block, and how many players are alive.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { ShownVote } from './vote-clock.ts';

/** A player as the vote shows them. */
export interface VoteSeat {
	seatId: SeatId;
	name: string;
	/** Dead as the town sees it. */
	dead?: boolean;
	/** In the ring but not in the game. */
	notInPlay?: boolean;
}

/** Who has the most votes today, and how many. */
export interface VoteBlock {
	seatId: SeatId;
	votes: number;
}

export interface VoteTally {
	/** Left out of a secret vote, and of one that is only counted. */
	needed?: number;
	/** Who those votes beat; left out when they are the fewest that count. */
	beats?: SeatId;
	alive: number;
	total: number;
}

export function voteTally(
	vote: Pick<ShownVote, 'needed' | 'hidden' | 'nominee'>,
	seats: readonly VoteSeat[],
	block?: VoteBlock
): VoteTally {
	const playing = seats.filter((seat) => !seat.notInPlay);
	const needed = vote.hidden ? undefined : vote.needed;
	const beats = block && needed === block.votes + 1 && block.seatId !== vote.nominee;
	return {
		...(needed !== undefined && { needed }),
		...(beats && { beats: block.seatId }),
		alive: playing.filter((seat) => !seat.dead).length,
		total: playing.length
	};
}
