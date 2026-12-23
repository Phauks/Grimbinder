/**
 * Votes on a logged nomination (M9a): who raised their hand, the ghost votes and vote tokens
 * that spends, and the warnings for a vote the rules forbid. It never refuses one: the
 * Storyteller tallies an illegal vote anyway and has a private word later
 * (https://wiki.bloodontheclocktower.com/Butler, How to Run).
 */
import { getSeat, registersAsDead } from '#lib/core/model/selectors.ts';
import type { Game, NominationVotes, SeatId } from '#lib/core/model/types.ts';
import {
	carriersOf,
	mustVoteNow,
	uncountedVote,
	voteWorth,
	voterRule
} from '#lib/core/rules/day/vote-weights.ts';
import { ghostVotesRestored, mayVote, votesSecret } from '#lib/core/rules/day/voting-table.ts';
import { blockThreshold, votesWithoutToken } from '#lib/core/rules/day/voting.ts';
import type { GameEvent } from '../events.ts';
import { entryOfKind, refuse, seatOf, type Deciders } from './shared.ts';

/** The events that give back what a vote record spent: its ghost votes and vote tokens. */
export function releaseVotes(game: Game, votes: NominationVotes | undefined): GameEvent[] {
	if (!votes) return [];
	const events: GameEvent[] = [];
	for (const seatId of votes.ghostVotes ?? []) {
		if (getSeat(game, seatId)?.ghostVoteUsed) events.push({ type: 'GhostVoteRestored', seatId });
	}
	for (const seatId of votes.tokens ?? []) {
		const seat = getSeat(game, seatId);
		if (seat) events.push({ type: 'VoteTokensSet', seatId, count: (seat.voteTokens ?? 0) + 1 });
	}
	return events;
}

export const VOTES_DECIDERS: Deciders<'RecordVotes' | 'GiveVoteToken' | 'RegainGhostVotes'> = {
	RegainGhostVotes(game, command, ctx, warn) {
		const seats = ghostVotesRestored(game, ctx.characters, true);
		if (!seats.length) warn('no-change', 'no dead player has used their vote token');
		return seats.map((seatId) => ({ type: 'GhostVoteRestored', seatId }));
	},

	RecordVotes(game, command, ctx, warn) {
		const entry = entryOfKind(game, command.entryId, 'nomination');
		const old = entry.votes;
		if (command.voters === undefined) {
			if (!old) {
				warn('no-change', 'no votes are recorded');
				return [];
			}
			const next: typeof entry = { ...entry };
			delete next.votes;
			return [...releaseVotes(game, old), { type: 'DayEntryReplaced', entry: next }];
		}
		const picked = new Set(command.voters.map((s) => seatOf(game, s).seatId));
		const voters = game.seating.filter((s) => picked.has(s));
		if (old && JSON.stringify(old.voters) === JSON.stringify(voters)) {
			warn('no-change', 'the votes are unchanged');
			return [];
		}
		const { characters } = ctx;
		// What the old record spent and still applies stays spent; the rest comes back.
		const keep = (list: SeatId[] | undefined) => (list ?? []).filter((s) => picked.has(s));
		const ghostVotes = keep(old?.ghostVotes);
		const tokens = keep(old?.tokens);
		const events: GameEvent[] = releaseVotes(game, {
			voters: [],
			ghostVotes: (old?.ghostVotes ?? []).filter((s) => !picked.has(s)),
			tokens: (old?.tokens ?? []).filter((s) => !picked.has(s))
		});
		const tokensLeft = new Map<SeatId, number>();
		for (const e of events) if (e.type === 'VoteTokensSet') tokensLeft.set(e.seatId, e.count);

		for (const seatId of voters) {
			const seat = game.seats[seatId];
			if (seat.notInPlay) warn('not-in-play', 'a voter is not in play yet');
			const allowed = mayVote(game, seatId, characters);
			if (!allowed.ok) {
				// Counted as the Storyteller recorded it, but spends nothing it may not use.
				warn('may-not-vote', 'a voter may not vote today', [allowed.by]);
				continue;
			}
			const voter = voterRule(game, seatId, characters);
			// With eyes closed, a jinx lets them raise their hand anyway; the vote counts only if
			// their master voted (the Butler with the Organ Grinder).
			if (voter?.rule.onlyWith && !uncountedVote(game, voter.characterId, characters)) {
				const masters = carriersOf(game, voter.characterId, voter.rule.onlyWith);
				if (!masters.some((m) => picked.has(m)))
					warn('only-votes-with', 'a voter may only vote with another player', [voter.characterId]);
			}
			const dead = registersAsDead(game, seatId, ctx.characters);
			if (dead) {
				if (votesWithoutToken(game, seatId, characters) !== undefined) continue;
				if (ghostVotes.includes(seatId)) continue;
				if (seat.ghostVoteUsed) {
					warn('no-ghost-vote', 'a dead voter has already used their ghost vote');
					continue;
				}
				ghostVotes.push(seatId);
				events.push({ type: 'GhostVoteSpent', seatId });
			} else if (voter?.rule.needsToken && !tokens.includes(seatId)) {
				const held = tokensLeft.get(seatId) ?? seat.voteTokens ?? 0;
				if (held < 1) {
					warn('no-vote-token', 'a voter needs a vote token to vote', [voter.characterId]);
					continue;
				}
				tokens.push(seatId);
				events.push({ type: 'VoteTokensSet', seatId, count: held - 1 });
			}
		}
		for (const seatId of game.seating) {
			if (picked.has(seatId) || game.seats[seatId].notInPlay) continue;
			if (!mayVote(game, seatId, characters).ok) continue;
			const voter = voterRule(game, seatId, characters);
			if (voter && mustVoteNow(game, voter.rule, ctx.characters))
				warn('must-vote', 'a player who must vote did not', [voter.characterId]);
		}

		const votes: NominationVotes = { voters };
		const inOrder = (list: SeatId[]) => game.seating.filter((s) => list.includes(s));
		if (ghostVotes.length > 0) votes.ghostVotes = inOrder(ghostVotes);
		if (tokens.length > 0) votes.tokens = inOrder(tokens);
		const count = voters.reduce((sum, s) => sum + voteWorth(game, s, characters), 0);
		if (count !== voters.length) votes.count = count;
		// Corrected later, a vote keeps what it needed then: an execution since changes the living.
		const needed = old?.needed ?? blockThreshold(game, characters).needed;
		if (needed !== undefined) votes.needed = needed;
		if (old?.secret || votesSecret(game, characters)) votes.secret = true;
		return [...events, { type: 'DayEntryReplaced', entry: { ...entry, votes } }];
	},

	GiveVoteToken(game, command, ctx, warn) {
		const from = seatOf(game, command.from);
		const to = seatOf(game, command.to);
		if (from.seatId === to.seatId) refuse('same-seat', 'a player cannot give themself a token');
		if (!registersAsDead(game, from.seatId, ctx.characters)) {
			warn('giver-not-dead', 'only a dead player gives their vote token');
		}
		if (!voterRule(game, to.seatId, ctx.characters)?.rule.needsToken) {
			warn('needs-no-token', 'vote tokens are only given to a player who needs one to vote');
		}
		const events: GameEvent[] = [];
		if (from.ghostVoteUsed) warn('no-ghost-vote', 'the giver has already used their ghost vote');
		else events.push({ type: 'GhostVoteSpent', seatId: from.seatId });
		events.push({ type: 'VoteTokensSet', seatId: to.seatId, count: (to.voteTokens ?? 0) + 1 });
		return events;
	}
};
