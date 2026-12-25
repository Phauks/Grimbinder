/**
 * What the Storyteller's device tells the room to open a vote on a nomination from players'
 * phones (`room-nomination-vote.ts`): the order the count goes round, who has no vote to
 * give and the votes needed. That is worked out from the seats as the town sees them, never
 * from the game itself, so a phone learns nothing the table doesn't know: a player who only
 * seems dead counts as dead, and a drunk character's voting rule still seems to work. What each
 * hand is worth (`worth`) is the game's own, and the room tells it only as a hand is counted.
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import {
	voteOrder,
	type NominationOffer,
	type VoteCounting,
	type VoteWorths
} from './room-nomination-vote.ts';
import { keptFrom } from '#lib/core/rules/day/kept-from.ts';
import { storytellerNominators, todaysNominations } from '#lib/core/rules/day/nominations.ts';
import { voteWorth } from '#lib/core/rules/day/vote-weights.ts';
import { townCounts, type TownSeat } from '#lib/core/rules/day/voting.ts';
import { townVoting, votesSecret } from '#lib/core/rules/day/voting-table.ts';

type Seat = TownSeat & { seatId: SeatId };

/** A vote on anyone at the table: only the order it is counted in depends on who. */
interface TableVote {
	counting: VoteCounting;
	/** Everyone at the table, in seating order. */
	seats: SeatId[];
	barred: SeatId[];
	needed?: number;
	secret: boolean;
	worth?: VoteWorths;
}

export type PhoneVote = Omit<TableVote, 'seats'> & { order: SeatId[] };

/** The vote on `nominee`, or undefined in a game whose day has no vote the app counts. */
export function phoneVote(
	game: Game,
	all: readonly Seat[],
	nominee: SeatId,
	characters: CharacterLookup
): PhoneVote | undefined {
	const vote = tableVote(game, all, characters);
	if (!vote) return undefined;
	const { seats, ...rest } = vote;
	return { ...rest, order: voteOrder(seats, nominee) };
}

function tableVote(
	game: Game,
	all: readonly Seat[],
	characters: CharacterLookup,
	slow = false
): TableVote | undefined {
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
	// A slow game's votes are all open at once, so none is the later one.
	if (!slow && ruleset.day.kind === 'block' && needed !== undefined && !secret) {
		const most = Math.max(
			0,
			...todaysNominations(game).map((n) => n.votes?.count ?? n.votes?.voters.length ?? 0)
		);
		if (most >= needed) needed = most + 1;
	}
	const worth: VoteWorths = Object.fromEntries(
		seats
			.map((s) => [s.seatId, voteWorth(game, s.seatId, characters)] as const)
			.filter(([, votes]) => votes !== 1)
	);
	return {
		counting: ruleset.day.votes,
		seats: seats.map((s) => s.seatId),
		barred: seats.filter((s) => !mayVote(s)).map((s) => s.seatId),
		...(needed === undefined ? {} : { needed }),
		secret,
		...(Object.keys(worth).length ? { worth } : {})
	};
}

/**
 * Whether a hand from this seat spends its ghost vote, as the town sees it: a dead player with
 * theirs left, unless a rule the town knows lets the dead vote without one (the Voudon).
 */
export function spendsGhostVote(
	seats: readonly Seat[],
	seatId: SeatId,
	characters: Pick<CharacterLookup, 'get'>
): boolean {
	const seat = seats.find((s) => s.seatId === seatId);
	return (
		!!seat?.dead && seat.ghostVote === 'unused' && !townVoting(seats, characters).deadNeedNoToken
	);
}

/** The limits a slow game's room keeps to while the Storyteller is away. */
function alone(
	seats: readonly Seat[],
	{ perDay, nominatedOnce }: ReturnType<typeof rulesetOf>['nominations'],
	deadVoteFreely: boolean | undefined
): Pick<NominationOffer, 'perDay' | 'nominatedOnce' | 'left'> {
	const dead = deadVoteFreely ? [] : seats.filter((s) => s.dead);
	return {
		...(perDay === undefined ? {} : { perDay }),
		...(nominatedOnce ? { nominatedOnce } : {}),
		left: Object.fromEntries(
			dead.map((s) => [s.seatId, s.votes ?? (s.ghostVote === 'used' ? 0 : 1)])
		)
	};
}

/** Whether players may nominate: nobody may out of the day, nor before the Storyteller opens them. */
export type NominationStage = 'open' | 'closed' | 'not-day';

/**
 * What players may nominate for themselves now (`by: 'players'` in the game's nominations), with
 * the vote a nomination opens, or undefined in a game whose host records them. Like the vote, it
 * goes by what the town sees: a player a hidden ability lets nominate (a dead Banshee, a second
 * one for the Butcher) has it recorded by the Storyteller, and so does an exile: Travellers are
 * exiled, not nominated, with a count of its own (`neededToExile`). Out of the day
 * nobody may, nor before the Storyteller opens nominations (Trevor, 2026-12-24).
 *
 * In a `slow` game players always nominate for themselves, as nobody is there to do it for them,
 * and the offer has what the room needs to keep to the limits alone.
 */
export function nominationOffer(
	game: Game,
	all: readonly Seat[],
	stage: NominationStage,
	characters: CharacterLookup,
	slow = false
): NominationOffer | undefined {
	const limits = rulesetOf(game.script).nominations;
	const vote = slow || limits.by === 'players' ? tableVote(game, all, characters, slow) : undefined;
	if (!vote) return undefined;
	const seats = all.filter((s) => !s.notInPlay);
	const today = todaysNominations(game);
	const made = (id: SeatId) =>
		[...today.map((n) => n.nominator), ...storytellerNominators(game)].filter((s) => s === id)
			.length;
	/** A Traveller the town knows, under whom only the Storyteller nominates (the Bishop). */
	const hostOnly = seats.some((s) => {
		const rule = s.traveller && !s.dead && characters.get(s.traveller)?.rules?.nominating;
		return rule && 'by' in rule && rule.by === 'storyteller';
	});
	const open = stage === 'open' && !hostOnly;
	/** Sent out of the village for the day, as the town was told (Ultimate Werewolf's Old Hag). */
	const kept = (id: SeatId, what: 'nominating' | 'nominated') =>
		keptFrom(game, id, what, characters) !== undefined;
	return {
		...vote,
		...(slow ? alone(seats, limits, townVoting(seats, characters).deadNeedNoToken) : {}),
		...(stage === 'closed' && !hostOnly ? { closed: true as const } : {}),
		by: seats
			.filter((s) => open && !(limits.livingOnly && s.dead))
			.map((s) => s.seatId)
			.filter((id) => made(id) < (limits.perDay ?? Infinity) && !kept(id, 'nominating')),
		of: seats
			.filter((s) => !s.traveller)
			.map((s) => s.seatId)
			.filter((id) => !(limits.nominatedOnce && today.some((n) => n.nominee === id)))
			.filter((id) => !kept(id, 'nominated'))
	};
}
