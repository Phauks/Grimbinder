/**
 * What the Storyteller's device tells the room to open a vote on a nomination from players'
 * phones (`room-nomination-vote.ts`): the order the count goes round, who has no vote to
 * give and the votes needed. All of it is worked out from the seats as the town sees them, never
 * from the game itself, so a phone learns nothing the table doesn't know: a player who only
 * seems dead counts as dead, and a drunk character's voting rule still seems to work.
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { voteOrder, type VoteCounting } from './room-nomination-vote.ts';
import { keptFrom } from '#lib/core/rules/day/kept-from.ts';
import { todaysNominations } from '#lib/core/rules/day/nominations.ts';
import { townCounts, type TownSeat } from '#lib/core/rules/day/voting.ts';
import { townVoting, votesSecret } from '#lib/core/rules/day/voting-table.ts';

type Seat = TownSeat & { seatId: SeatId };

export interface PhoneVote {
	counting: VoteCounting;
	order: SeatId[];
	barred: SeatId[];
	needed?: number;
	secret: boolean;
}

/** The vote on `nominee`, or undefined in a game whose day has no vote the app counts. */
export function phoneVote(
	game: Game,
	all: readonly Seat[],
	nominee: SeatId,
	characters: CharacterLookup
): PhoneVote | undefined {
	const ruleset = rulesetOf(game.script);
	if (ruleset.day.kind === 'none') return undefined;
	const seats = all.filter((s) => !s.notInPlay);
	const table = townVoting(seats, characters);
	const secret = votesSecret(game, characters);
	/** A Traveller the town knows, whose rule leaves voting to them and the dead (the Voudon). */
	const only = seats.find(
		(s) =>
			!s.dead &&
			s.traveller &&
			characters.get(s.traveller)?.rules?.voting?.voters === 'self-and-dead'
	);
	const mayVote = (seat: Seat) => {
		// Said aloud at dawn, so the town knows it (Ultimate Werewolf's Old Hag).
		if (keptFrom(game, seat.seatId, 'voting', characters)) return false;
		if (!seat.dead) return !only || only === seat;
		if (ruleset.death.vote === 'none') return false;
		return !!table.deadNeedNoToken || (seat.votes ?? (seat.ghostVote === 'used' ? 0 : 1)) > 0;
	};
	let { needed } = townCounts(seats, table, ruleset);
	// A later nominee needs more votes than the most any had today, once that reached the block.
	if (ruleset.day.kind === 'block' && needed !== undefined && !secret) {
		const worth = new Map(seats.map((s) => [s.seatId, s.votes ?? 1]));
		const most = Math.max(
			0,
			...todaysNominations(game).map((n) =>
				(n.votes?.voters ?? []).reduce((sum, s) => sum + (worth.get(s) ?? 1), 0)
			)
		);
		if (most >= needed) needed = most + 1;
	}
	return {
		counting: ruleset.day.votes,
		order: voteOrder(
			seats.map((s) => s.seatId),
			nominee
		),
		barred: seats.filter((s) => !mayVote(s)).map((s) => s.seatId),
		...(needed === undefined ? {} : { needed }),
		secret
	};
}
