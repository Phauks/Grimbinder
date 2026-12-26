/**
 * Votes that stay open, in a slow game (plan M198): players read hours apart, so a nomination's
 * vote is open until the day's time is up, several at once, and a hand goes up or comes down
 * whenever its player has a moment. Nothing waits for the Storyteller: the room takes the
 * nominations and the hands with their app closed, and their device records both once it is back
 * (features/nomination-vote/slow-count.svelte.ts).
 *
 * Who may nominate and vote is the game's own, as the Storyteller's device last worked it out
 * from what the town sees (`NominationOffer`). There is no count round the table, as everyone
 * sees the hands all day; a secret vote's stay hidden. Players nominate until the last quarter
 * of the day, so that everyone has time to vote on the last one.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage } from './room-protocol.ts';
import type { NominationOffer } from './room-nomination-vote.ts';
import { STORYTELLER } from './room-voice.ts';
import type { RoomState } from './room.ts';
import type { SlowPlanView } from './slow-plans.ts';

const MAX_VOTES = 40;
const MAX_ID = 100;

export interface SlowVote {
	voteId: string;
	/** Left out when the Storyteller nominated. */
	nominator?: SeatId;
	nominee: SeatId;
	hands: SeatId[];
}

/** A day's votes, as the room keeps them and the Storyteller's device sees them. */
export interface SlowVotes {
	gameId: string;
	/** The day they belong to. */
	day: number;
	/** In the order they were nominated. */
	votes: SlowVote[];
	/** The Storyteller's device recorded them, for the day that ended at this time. */
	recorded?: number;
}

/** What a player's device sees of them. */
export interface SlowVotesView {
	votes: (SlowVote & {
		/** A secret vote: `hands` holds this player's own at most. */
		hidden?: true;
	})[];
	/** Votes needed, as the town works them out; none in a game with no number to reach. */
	needed?: number;
	/** This player has a vote to give now. */
	mayVote?: true;
	/** The day's time is up: no hand moves. */
	over?: true;
	/** What this player planned ahead (slow-plans.ts); on nobody else's device. */
	plans?: SlowPlanView[];
}

/** The day being played in a slow game, on the room's clock. */
function slowDay(room: RoomState) {
	return room.public?.slow && room.stage?.kind === 'day' ? room.stage : undefined;
}

/** Today's votes. */
function today(room: RoomState): SlowVotes | undefined {
	const { slowVotes } = room;
	const day = slowDay(room);
	return day && slowVotes?.gameId === room.gameId && slowVotes?.day === day.number
		? slowVotes
		: undefined;
}

const withVotes = (room: RoomState, votes: SlowVote[]): RoomState => ({
	...room,
	slowVotes: { gameId: room.gameId!, day: slowDay(room)!.number, ...today(room), votes }
});

/** How many hands this seat may have up at once: a dead player's are the votes they have left. */
export const votesLeft = (offer: NominationOffer | undefined, seatId: SeatId): number =>
	!offer?.seats.includes(seatId) || offer.barred.includes(seatId)
		? 0
		: (offer.left?.[seatId] ?? Infinity);

/** Whom `seatId` may nominate now; undefined in any other game, or with no seat. */
export function slowNominees(room: RoomState, seatId?: SeatId): SeatId[] | undefined {
	const { nominating: offer } = room;
	if (!room.public?.slow || !offer || !seatId) return undefined;
	const day = slowDay(room);
	if (!day || day.late || day.over || !offer.by.includes(seatId)) return [];
	const votes = today(room)?.votes ?? [];
	if (votes.filter((v) => v.nominator === seatId).length >= (offer.perDay ?? Infinity)) return [];
	return offer.of.filter((s) => !offer.nominatedOnce || !votes.some((v) => v.nominee === s));
}

/** Another vote, on a nomination a player made or the Storyteller recorded. */
function open(
	room: RoomState,
	vote: { voteId: unknown; nominator?: SeatId; nominee: SeatId }
): RoomState {
	const { voteId, nominator, nominee } = vote;
	const votes = today(room)?.votes ?? [];
	const seated = (id: SeatId) => room.public!.seats.some((s) => s.seatId === id);
	if (
		typeof voteId !== 'string' ||
		!voteId ||
		voteId.length > MAX_ID ||
		votes.length >= MAX_VOTES ||
		!seated(nominee) ||
		(nominator !== undefined && !seated(nominator)) ||
		votes.some((v) => v.voteId === voteId || (v.nominator === nominator && v.nominee === nominee))
	)
		return room;
	const next: SlowVote = { voteId, ...(nominator ? { nominator } : {}), nominee, hands: [] };
	return withVotes(room, [...votes, next]);
}

/**
 * A hand up or down. A dead player with no vote left for another nomination takes their earliest
 * one back, so changing their mind is one press and never costs them the vote.
 */
function hand(
	room: RoomState,
	voteId: unknown,
	seatId: SeatId,
	up: unknown,
	most: number
): RoomState {
	const votes = today(room)?.votes ?? [];
	const vote = votes.find((v) => v.voteId === voteId);
	if (!vote || typeof up !== 'boolean' || vote.hands.includes(seatId) === up) return room;
	if (up && most < 1) return room;
	const lowered = (v: SlowVote) => ({ ...v, hands: v.hands.filter((s) => s !== seatId) });
	let over = votes.filter((v) => v !== vote && v.hands.includes(seatId)).length + 1 - most;
	return withVotes(
		room,
		votes.map((v) => {
			if (v === vote) return up ? { ...v, hands: [...v.hands, seatId] } : lowered(v);
			return up && v.hands.includes(seatId) && over-- > 0 ? lowered(v) : v;
		})
	);
}

/**
 * The next room for a message about a vote, or undefined when it is about something else or the
 * game isn't a slow one.
 */
export function slowVoteMessage(
	room: RoomState,
	by: string,
	message: ClientMessage
): RoomState | undefined {
	if (!room.public?.slow) return undefined;
	const day = slowDay(room);
	if (by !== STORYTELLER) {
		if (message.type !== 'nominate' && message.type !== 'raise-hand') return undefined;
		const seatId = room.members.find((m) => m.memberId === by)?.seatId;
		if (!seatId || !day || day.over) return room;
		if (message.type === 'raise-hand')
			return hand(room, message.voteId, seatId, message.up, votesLeft(room.nominating, seatId));
		const { voteId, nominee } = message;
		return slowNominees(room, seatId)?.includes(nominee)
			? open(room, { voteId, nominator: seatId, nominee })
			: room;
	}
	switch (message.type) {
		case 'open-nomination-vote':
			return day && !day.over ? open(room, message) : room;
		case 'close-nomination-vote': {
			const votes = today(room)?.votes ?? [];
			const kept = votes.filter((v) => v.voteId !== message.voteId);
			return kept.length === votes.length ? room : withVotes(room, kept);
		}
		case 'nomination-hand':
			// The Storyteller's word on a hand is final, as it is round a table.
			return room.public.seats.some((s) => s.seatId === message.seatId)
				? hand(room, message.voteId, message.seatId, message.up, Infinity)
				: room;
		case 'slow-votes-recorded': {
			const now = today(room);
			return now && day?.over ? { ...room, slowVotes: { ...now, recorded: day.endsAt } } : room;
		}
	}
	return undefined;
}

/**
 * After the table changed: the votes go with their day, and until it is over a hand comes down
 * whose player left the table or, since they raised it, lost their vote.
 */
export function keepSlowVotes(room: RoomState): RoomState {
	if (!room.slowVotes) return room;
	const now = today(room);
	if (!now) {
		const { slowVotes: _gone, ...rest } = room;
		void _gone;
		return rest;
	}
	const offer = room.nominating;
	const seated = new Set(room.public!.seats.map((s) => s.seatId));
	const there = now.votes.filter(
		(v) => seated.has(v.nominee) && (v.nominator === undefined || seated.has(v.nominator))
	);
	if (slowDay(room)!.over || !offer) return withVotes(room, there);
	const used = new Map<SeatId, number>();
	const keeps = (seatId: SeatId) => {
		const count = (used.get(seatId) ?? 0) + 1;
		used.set(seatId, count);
		return count <= votesLeft(offer, seatId);
	};
	// The latest first: a player who dies with several hands up keeps the last they were asked for.
	return withVotes(
		room,
		there
			.toReversed()
			.map((v) => ({ ...v, hands: v.hands.filter(keeps) }))
			.toReversed()
	);
}

/** A slow game's day or night and its open votes, as the Storyteller's device has them. */
export const slowHostView = ({ stage, slowVotes }: RoomState) => ({ stage, slowVotes });

/** Today's votes as the device in `seatId`, or one watching, sees them; none in any other game. */
export function slowVotesView(room: RoomState, seatId?: SeatId): SlowVotesView | undefined {
	if (!room.public?.slow) return undefined;
	const { nominating: offer } = room;
	const secret = !!offer?.secret;
	const over = !!slowDay(room)?.over;
	return {
		votes: (today(room)?.votes ?? []).map((v) =>
			secret ? { ...v, hands: v.hands.filter((s) => s === seatId), hidden: true } : v
		),
		...(offer?.needed === undefined ? {} : { needed: offer.needed }),
		...(seatId && !over && votesLeft(offer, seatId) > 0 ? { mayVote: true } : {}),
		...(over ? { over } : {})
	};
}
