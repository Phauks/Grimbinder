/**
 * A nomination's tally after vote weights, for the `tallyOf` probe.
 */
import type { DayEntry } from '#lib/core/model/types.ts';
import { voteWorth } from '#lib/core/rules/day/vote-weights.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';

export type Nomination = Extract<DayEntry, { kind: 'nomination' }>;

/** A nomination's recorded votes added up: each voter's worth, in seat order. */
export interface VoteTally {
	total: number;
	votes: { seatId: SeatId; worth: number }[];
}

/**
 * The tally of a nomination's recorded votes, or undefined while none are recorded. Each
 * vote counts as it would now (`voteWorth`): a weight that ended since the vote (the Thief
 * died) no longer shows.
 */
export function tallyOf(
	game: Game,
	nomination: Nomination,
	characters: CharacterLookup
): VoteTally | undefined {
	if (!nomination.votes) return undefined;
	const votes = nomination.votes.voters.map((seatId) => ({
		seatId,
		worth: voteWorth(game, seatId, characters)
	}));
	return { total: votes.reduce((sum, v) => sum + v.worth, 0), votes };
}
