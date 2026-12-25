/**
 * Voting on a nomination from players' phones (plan M133; Trevor, 2026-12-17: hands on the
 * board, a clock hand and the count in the middle). The Storyteller opens a vote on a nomination
 * they recorded, or a player nominates from their own phone where the game has them do it
 * (Trevor, 2026-12-22: "Some games nominations may be facilitate by storytellers, others it
 * would be a button"); each seated player raises or lowers their own hand on their phone. Only
 * the Storyteller starts the count ("storyteller initiates vote count").
 *
 * How it is counted is the game's own (`day.votes` in its ruleset; Trevor, 2026-12-17: "In
 * clocktower, votes are counted in sequence. In other games, it may be at a single instance of
 * time"). In `sequence` the Storyteller's hand goes round the table clockwise, ending with the
 * nominated player, and a hand counts if it is up when the clock hand reaches it. `together`,
 * the hands stay hidden until the Storyteller counts them all at once.
 *
 * The room only keeps whose hands are up. The Storyteller's device records the voters in the
 * game, and can raise or lower any hand (a player with no phone; warn, never lock). Nothing here
 * says who a player is: it holds seats, and who can't raise a hand is what the town sees.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage } from './room-protocol.ts';
import type { RoomState } from './room.ts';
import { STORYTELLER } from './room-voice.ts';

/** How the hands are counted: one at a time round the table, or all at once. */
export type VoteCounting = 'sequence' | 'together';

/** How long the 3, 2, 1 at the start of a nomination runs (Trevor, 2026-12-24) before its count can start. */
export const COUNTDOWN_MS = 3000;

/** What a counted vote can come to, said on every device ("The Nomination of X failed. Y is on the block"). */
const OUTCOMES = ['on-the-block', 'tied', 'short'] as const;

export interface NominationOutcome {
	result: (typeof OUTCOMES)[number];
	/** Who was on the block until this vote. */
	before?: SeatId;
}

/** Votes by seat, for the seats whose hand isn't worth just one. */
export type VoteWorths = Record<SeatId, number>;

export interface NominationVote {
	/** Changes with every vote, so a hand raised for the last one is ignored. */
	voteId: string;
	/** The game it belongs to; another game has no vote open. */
	gameId: string;
	/** Left out when the Storyteller nominated (the Bishop). */
	nominator?: SeatId;
	nominee: SeatId;
	counting: VoteCounting;
	/** Every seat the count reaches, in its order, the nominated player last. */
	order: SeatId[];
	/** Seats with no vote to give as the town sees it: their phones can't raise a hand. */
	barred?: SeatId[];
	/** Votes needed, as the town works them out; absent in a game with no number to reach. */
	needed?: number;
	/** How many seats of `order` the count has reached: 0 before it starts. */
	counted: number;
	/** The Storyteller moved on from the accusation to the defence (nomination-talk.ts). */
	defending?: true;
	/** The seats whose hand is up. */
	hands: SeatId[];
	/** Everyone votes with eyes closed and no tally is told (the ruling of a `secret` rule). */
	secret?: true;
	/**
	 * What a hand adds to the count where that isn't 1 (`voteWorth`: the Thief's -1, the
	 * Bureaucrat's 3). The town hears it as the hand is counted and not before, so a view has only
	 * the counted hands'.
	 */
	worth?: VoteWorths;
	/** A player nominated from their own device; the Storyteller's records it when it hears. */
	byPlayer?: true;
	/** When it was opened, in the room's own time. */
	openedAt: number;
	/** The votes are recorded and this came of them: shown until the next nomination, or closed. */
	outcome?: NominationOutcome;
}

/**
 * Who may nominate whom from their own device now, in a game whose players nominate
 * (`phone-vote.ts` `nominationOffer`), and the vote it opens. Sent with the table, so the room
 * opens the vote for everyone by itself. A phone is told only whom it may nominate itself: the
 * rest (a secret vote) could say what is in play.
 */
export interface NominationOffer {
	/** The Storyteller hasn't opened today's nominations yet, so `by` is empty. */
	closed?: true;
	by: SeatId[];
	of: SeatId[];
	counting: VoteCounting;
	/** Everyone the count goes round, in seating order. */
	seats: SeatId[];
	barred: SeatId[];
	needed?: number;
	secret: boolean;
	worth?: VoteWorths;
	/**
	 * A slow game's room keeps to the limits by itself, with the Storyteller away (slow-votes.ts):
	 * nominations a day each, whether a player is nominated only once, and the votes the dead have left.
	 */
	perDay?: number;
	nominatedOnce?: true;
	left?: Record<SeatId, number>;
}

/** What every device is told of the 3, 2, 1: how much is left of it, as their clocks differ. */
interface Countdown {
	/** In ms; left out once it is over. */
	startsIn?: number;
}

/** The vote as the Storyteller's device sees it. */
export type NominationVoteHostView = Omit<NominationVote, 'openedAt'> & Countdown;

/** The vote as a phone or Public Town may see it. */
export interface NominationVoteView
	extends Omit<NominationVote, 'gameId' | 'secret' | 'byPlayer' | 'openedAt'>, Countdown {
	/** Others' hands are not told, so `hands` holds this phone's own at most. */
	hidden?: true;
}

const MAX_SEATS = 40;
const MAX_ID = 100;
const MAX_WORTH = 99;

/** The vote open in the game on the table. */
function current(room: RoomState): NominationVote | undefined {
	const vote = room.nominationVote;
	return vote?.gameId === room.gameId ? vote : undefined;
}

/**
 * Whether the room knows it isn't the day, as the board last said: nobody nominates or votes in
 * Setup or at night (Trevor, 2026-12-23: "Game allows nomination when not in day phase").
 */
function outOfDay(room: RoomState): boolean {
	const phase = room.public?.now?.kind;
	return phase === 'setup' || phase === 'night';
}

/** The count has reached everyone. */
export function voteCounted(vote: Pick<NominationVote, 'order' | 'counted'>): boolean {
	return vote.counted >= vote.order.length;
}

/** The count has reached this seat, so its phone can't change its hand. */
export function handCounted(
	vote: Pick<NominationVote, 'order' | 'counted'>,
	seatId: SeatId
): boolean {
	const at = vote.order.indexOf(seatId);
	return at >= 0 && at < vote.counted;
}

/** The hands that were up when the count reached them. */
export function countedHands(vote: Pick<NominationVote, 'order' | 'counted' | 'hands'>): SeatId[] {
	return vote.hands.filter((s) => handCounted(vote, s));
}

/**
 * The order the count goes round the table: clockwise from the player after the nominated one,
 * who is last (https://wiki.bloodontheclocktower.com/Glossary, "Vote").
 */
export function voteOrder(seating: readonly SeatId[], nominee: SeatId): SeatId[] {
	const at = seating.indexOf(nominee);
	return [...seating.slice(at + 1), ...seating.slice(0, at + 1)];
}

function seatIds(room: RoomState, raw: unknown): SeatId[] {
	if (!Array.isArray(raw)) return [];
	const known = new Set<unknown>(room.public?.seats.map((s) => s.seatId));
	return [...new Set(raw.filter((s): s is SeatId => known.has(s)))].slice(0, MAX_SEATS);
}

function worthOf(raw: unknown, order: readonly SeatId[]): VoteWorths | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const given = raw as Record<string, unknown>;
	const worth = order.flatMap((seatId): [SeatId, number][] => {
		const votes = Object.hasOwn(given, seatId) ? given[seatId] : undefined;
		return typeof votes === 'number' && Number.isInteger(votes) && Math.abs(votes) <= MAX_WORTH
			? [[seatId, votes]]
			: [];
	});
	return worth.length ? Object.fromEntries(worth) : undefined;
}

/** The votes these hands add up to. */
export function votesOfHands(
	{ worth }: Pick<NominationVote, 'worth'>,
	hands: readonly SeatId[]
): number {
	return hands.reduce((sum, seatId) => sum + (worth?.[seatId] ?? 1), 0);
}

/** Opens a vote in place of any open one; one on seats that aren't at the table is ignored. */
export function openNominationVote(
	room: RoomState,
	raw: Extract<ClientMessage, { type: 'open-nomination-vote' }>,
	now = Date.now()
): RoomState {
	const { voteId } = raw;
	if (outOfDay(room)) return room;
	if (!room.gameId || typeof voteId !== 'string' || !voteId || voteId.length > MAX_ID) return room;
	const order = seatIds(room, raw.order);
	const [nominator] = seatIds(room, [raw.nominator]);
	const [nominee] = seatIds(room, [raw.nominee]);
	// No nominator: the Storyteller nominated. One who isn't at the table is a mistake.
	if (!order.length || !nominee || (raw.nominator !== undefined && !nominator)) return room;
	const barred = seatIds(room, raw.barred);
	const { needed } = raw;
	const worth = worthOf(raw.worth, order);
	const reach = typeof needed === 'number' && Number.isInteger(needed) && needed > 0;
	return {
		...room,
		nominationVote: {
			voteId,
			gameId: room.gameId,
			...(nominator ? { nominator } : {}),
			nominee,
			counting: raw.counting === 'together' ? 'together' : 'sequence',
			order,
			...(barred.length ? { barred } : {}),
			...(reach ? { needed } : {}),
			counted: 0,
			hands: [],
			openedAt: now,
			...(raw.secret === true ? { secret: true as const } : {}),
			...(worth ? { worth } : {})
		}
	};
}

/**
 * Whom the phone in `seatId` may nominate now; undefined with no seat, or in a game
 * where players don't. */
export function nominationsFor(room: RoomState, seatId?: SeatId): SeatId[] | undefined {
	const { nominating } = room;
	if (!nominating || !seatId) return undefined;
	const vote = current(room);
	return (!vote || vote.outcome) && !room.ended && !outOfDay(room) && nominating.by.includes(seatId)
		? nominating.of
		: [];
}

/** A player nominates from their own device, which opens the vote for everyone at once. */
function nominate(room: RoomState, memberId: string, voteId: string, nominee: SeatId): RoomState {
	const nominator = room.members.find((m) => m.memberId === memberId)?.seatId;
	const { nominating } = room;
	if (!nominating || !nominator || !nominationsFor(room, nominator)?.includes(nominee)) return room;
	const { counting, seats, barred, needed, secret, worth } = nominating;
	const next = openNominationVote(room, {
		type: 'open-nomination-vote',
		voteId,
		nominator,
		nominee,
		counting,
		order: voteOrder(seats, nominee),
		barred,
		...(needed === undefined ? {} : { needed }),
		secret,
		...(worth ? { worth } : {})
	});
	return next.nominationVote && next !== room
		? { ...next, nominationVote: { ...next.nominationVote, byPlayer: true } }
		: room;
}

export function closeNominationVote(room: RoomState): RoomState {
	if (!room.nominationVote) return room;
	const { nominationVote: _closed, ...rest } = room;
	void _closed;
	return rest;
}

function setHand(room: RoomState, vote: NominationVote, seatId: SeatId, up: unknown): RoomState {
	const raised = vote.hands.includes(seatId);
	if (typeof up !== 'boolean' || up === raised || !vote.order.includes(seatId)) return room;
	const hands = up ? [...vote.hands, seatId] : vote.hands.filter((s) => s !== seatId);
	return { ...room, nominationVote: { ...vote, hands } };
}

/** A player's own hand: only in the open vote, with a vote to give, before the count reaches it. */
export function raiseHand(
	room: RoomState,
	memberId: string,
	voteId: unknown,
	up: unknown
): RoomState {
	const vote = current(room);
	const seatId = room.members.find((m) => m.memberId === memberId)?.seatId;
	if (!vote || !seatId || vote.voteId !== voteId) return room;
	if (vote.barred?.includes(seatId) || handCounted(vote, seatId)) return room;
	return setHand(room, vote, seatId, up);
}

/** What came of the vote, once its votes are recorded: it stays on the board to say so. */
function setOutcome(room: RoomState, vote: NominationVote, raw: unknown): RoomState {
	const { result, before } = (raw ?? {}) as Record<string, unknown>;
	const known = OUTCOMES.find((r) => r === result);
	const [leader] = seatIds(room, [before]);
	if (!known || !voteCounted(vote) || (before !== undefined && !leader)) return room;
	const outcome = { result: known, ...(leader ? { before: leader } : {}) };
	return { ...room, nominationVote: { ...vote, outcome } };
}

/** The Storyteller moves the count to its `counted`th seat; back is allowed, to count again. */
function moveCount(room: RoomState, vote: NominationVote, counted: unknown): RoomState {
	if (typeof counted !== 'number' || !Number.isInteger(counted)) return room;
	if (counted < 0 || counted > vote.order.length || counted === vote.counted) return room;
	// All at once: nobody is counted before the rest.
	if (vote.counting === 'together' && counted !== 0 && counted !== vote.order.length) return room;
	return { ...room, nominationVote: { ...vote, counted } };
}

/** The next room for a vote message from `by`, or undefined when it is about something else. */
export function nominationVoteMessage(
	room: RoomState,
	by: string,
	message: ClientMessage
): RoomState | undefined {
	if (by !== STORYTELLER) {
		if (message.type === 'nominate') return nominate(room, by, message.voteId, message.nominee);
		return message.type === 'raise-hand'
			? raiseHand(room, by, message.voteId, message.up)
			: undefined;
	}
	switch (message.type) {
		case 'open-nomination-vote':
			return openNominationVote(room, message);
		case 'close-nomination-vote':
			// Not one a player opened in the meantime.
			return message.voteId === undefined || message.voteId === room.nominationVote?.voteId
				? closeNominationVote(room)
				: room;
	}
	if (
		message.type !== 'move-nomination-vote' &&
		message.type !== 'nomination-hand' &&
		message.type !== 'nomination-outcome' &&
		message.type !== 'nomination-defence'
	)
		return undefined;
	const vote = current(room);
	if (!vote || vote.voteId !== message.voteId || vote.outcome) return room;
	if (message.type === 'nomination-outcome') return setOutcome(room, vote, message.outcome);
	if (message.type === 'nomination-defence')
		return vote.defending ? room : { ...room, nominationVote: { ...vote, defending: true } };
	return message.type === 'move-nomination-vote'
		? moveCount(room, vote, message.counted)
		: setHand(room, vote, message.seatId, message.up);
}

function countdown({ openedAt }: NominationVote, now: number): Countdown {
	const startsIn = Math.min(COUNTDOWN_MS, openedAt + COUNTDOWN_MS - now);
	return startsIn > 0 ? { startsIn } : {};
}

/** The vote as the Storyteller's device sees it: every hand. */
export function nominationVoteHostView(
	room: RoomState,
	now = Date.now()
): NominationVoteHostView | undefined {
	const vote = current(room);
	if (!vote) return undefined;
	const { openedAt: _at, ...shown } = vote;
	void _at;
	return { ...shown, ...countdown(vote, now) };
}

/**
 * The vote as the phone in `seatId`, or a Public Town (no seat), sees it. Hands counted one at a
 * time are up in front of everyone. Hands counted together show once they are, and a secret
 * vote's never do: until then a phone is told its own alone. What a hand is worth is told once it
 * is counted, as the Storyteller counts it out loud. What came of a secret vote is never told.
 */
export function nominationVoteView(
	room: RoomState,
	seatId?: SeatId,
	now = Date.now()
): NominationVoteView | undefined {
	const vote = current(room);
	if (!vote) return undefined;
	const {
		gameId: _game,
		byPlayer: _by,
		openedAt: _at,
		secret,
		hands,
		worth,
		outcome,
		...rest
	} = vote;
	void [_game, _by, _at];
	const shown = { ...rest, ...countdown(vote, now) };
	const hidden = secret || (vote.counting === 'together' && !voteCounted(vote));
	if (hidden) return { ...shown, hands: hands.filter((s) => s === seatId), hidden: true };
	const told = worthOf(worth, countedHands(vote));
	return { ...shown, hands, ...(told ? { worth: told } : {}), ...(outcome ? { outcome } : {}) };
}

/** After the table changed: a vote is over with its day, or once a player it is on or by left. */
export function keepNominationVote(room: RoomState): RoomState {
	const vote = room.nominationVote;
	if (!vote) return room;
	const seats = new Set(room.public?.seats.map((s) => s.seatId));
	const gone = (seatId?: SeatId) => seatId !== undefined && !seats.has(seatId);
	if (!current(room) || outOfDay(room) || gone(vote.nominator) || gone(vote.nominee))
		return closeNominationVote(room);
	if (vote.order.every((s) => seats.has(s))) return room;
	const order = vote.order.filter((s) => seats.has(s));
	return {
		...room,
		nominationVote: {
			...vote,
			order,
			counted: vote.order.slice(0, vote.counted).filter((s) => seats.has(s)).length,
			hands: vote.hands.filter((s) => seats.has(s))
		}
	};
}
