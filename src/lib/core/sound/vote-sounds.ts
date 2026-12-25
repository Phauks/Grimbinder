/**
 * When a vote on a nomination from players' phones makes a sound (a sound designer's list,
 * 2026-12-22: "Player votes", "Another player votes"): a player hears their own hand go up, and
 * the room hears each raised hand as the count reaches it, or once when hands are counted
 * together. While hands are hidden nothing sounds, as a phone that did would give its player away.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import {
	countedHands,
	voteCounted,
	votesOfHands,
	type NominationVoteHostView
} from '#lib/core/sync/room-nomination-vote.ts';

export interface VotesHeard {
	/** The seats whose hand just went up. */
	raised: SeatId[];
	/** The count just reached a raised hand. */
	counted: boolean;
	/** That hand made enough votes. */
	enough: boolean;
}

const SILENT: VotesHeard = { raised: [], counted: false, enough: false };

/** What is heard from one state of the vote to the next. */
export function votesHeard(
	before: NominationVoteHostView | undefined,
	after: NominationVoteHostView | undefined
): VotesHeard {
	if (!after || after.secret || before?.voteId !== after.voteId) return SILENT;
	const reached = (vote: NominationVoteHostView) =>
		vote.needed !== undefined && votesOfHands(vote, countedHands(vote)) >= vote.needed;
	const open = after.counting === 'sequence' || voteCounted(after);
	const counted = open && after.counted > before.counted && gainedCounted(before, after);
	return {
		raised:
			after.counting === 'sequence' ? after.hands.filter((s) => !before.hands.includes(s)) : [],
		counted,
		enough: counted && reached(after) && !reached(before)
	};
}

function gainedCounted(before: NominationVoteHostView, after: NominationVoteHostView): boolean {
	const had = countedHands(before);
	return countedHands(after).some((s) => !had.includes(s));
}
