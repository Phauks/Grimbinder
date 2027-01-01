/**
 * Someone watching follows one player (plan M235; Trevor's pick, 2026-12-31): until the game is
 * over their device is sent what that player's is, read only. The Storyteller allows it for the
 * game, off at first, and the player says yes too. Whoever they follow first is the only one
 * they may follow in that game, also after they stop or come back, so nobody collects secrets.
 * Everyone is told who follows whom, and when it started and ended, as what a player is told
 * privately is no longer theirs alone. Nothing written before it started is sent. Not in a slow
 * game: its private messages are kept, and for two people alone.
 *
 * The player chooses what comes with it (Trevor, 2027-01-01: "Allow players to denote what
 * spectators can see, notes, private messages, to follow, room transfers"): `FollowShare`.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import { isStorytellersOwn } from './room-lobby.ts';
import { nightInfoPlayerView } from './room-night-info.ts';
import { nominationVoteView } from './room-nomination-vote.ts';
import type { FollowedView, FollowSeen, PlayerView } from './room-protocol.ts';
import { memberRole, memberRoleUntil } from './room-roles.ts';
import { statsOfMember } from './room-stats.ts';
import type { RoomMember, RoomState } from './room.ts';
import { grimViewersOf } from './shared-grimoire.ts';
import { ownChat } from './storyteller-chat.ts';

/**
 * What a player may keep from their followers: their private messages, the notes and guesses on
 * their device (follow-notes.ts), and being taken along into their private talks and into Rooms.
 */
export const FOLLOW_SHARES = ['messages', 'notes', 'talks', 'rooms'] as const;
export type FollowShare = (typeof FOLLOW_SHARES)[number];

/** As they are until the player chooses: only the messages are in what they say yes to. */
const AT_FIRST: Readonly<Record<FollowShare, boolean>> = {
	messages: true,
	notes: false,
	talks: false,
	rooms: false
};

/** Following in the game on the table; people are named by member id. */
export interface RoomFollowing {
	gameId: string;
	/** The Storyteller lets people watching follow a player. */
	allowed?: true;
	/** The players who said yes. */
	agreed: string[];
	/** What each player chose of `FOLLOW_SHARES`. */
	shares?: Record<string, Partial<Record<FollowShare, boolean>>>;
	/** Every time someone followed a player, oldest first. */
	follows: Follow[];
}

/** One time someone followed a player: `since` and `until` in epoch ms, by the room's clock. */
interface Follow {
	follower: string;
	/** As they were called when they started, for once they left. */
	name?: string;
	player: string;
	since: number;
	/** Absent while they follow. */
	until?: number;
	/** The player sent them away, so they can't start again. */
	refused?: true;
	/** When they read the player's private messages, oldest first. */
	reads?: Span[];
}

/** From when to when, in epoch ms by the room's clock; no `until` while it goes on. */
export interface Span {
	since: number;
	until?: number;
}

/** Starting and stopping writes a line in people's chats each time, so only this often a game. */
const MOST_STARTS = 5;

type Seated = RoomMember & { seatId: SeatId };
type Followed = Seated & { since: number };

/** Following as it is in the game on the table; an earlier game's is over. */
function current(room: RoomState): RoomFollowing | undefined {
	return room.following?.gameId === room.gameId ? room.following : undefined;
}

function change(room: RoomState, next: Partial<RoomFollowing>): RoomState {
	if (!room.gameId) return room;
	const now = current(room) ?? { gameId: room.gameId, agreed: [], follows: [] };
	const { allowed, ...following } = { ...now, ...next };
	return { ...room, following: { ...following, ...(allowed && { allowed }) } };
}

const isOver = (room: RoomState) => !!room.ended && room.ended.gameId === room.gameId;

const memberOf = (room: RoomState, memberId: string) =>
	room.members.find((m) => m.memberId === memberId);

/** The Storyteller allows following in this game, or no longer does. */
export function setFollowing(room: RoomState, allow: unknown): RoomState {
	if (typeof allow !== 'boolean' || allow === followingAllowed(room)) return room;
	if (allow && room.public?.slow) return room;
	return change(room, { allowed: allow ? true : undefined });
}

export function followingAllowed(room: RoomState): boolean {
	return current(room)?.allowed === true && !room.public?.slow;
}

/** A seated player says whether they may be followed. Taking it back ends it at once. */
export function agreeToFollowers(room: RoomState, memberId: string, on: unknown): RoomState {
	const agreed = current(room)?.agreed ?? [];
	if (typeof on !== 'boolean' || on === agreed.includes(memberId)) return room;
	if (on && (!followingAllowed(room) || !memberOf(room, memberId)?.seatId)) return room;
	return change(room, {
		agreed: on ? [...agreed, memberId] : agreed.filter((id) => id !== memberId)
	});
}

/** Whether this player's followers get `what` of theirs. */
export const shares = (room: RoomState, memberId: string, what: FollowShare): boolean =>
	current(room)?.shares?.[memberId]?.[what] ?? AT_FIRST[what];

/** A seated player chooses whether their followers get `what`. */
export function chooseShare(
	room: RoomState,
	memberId: string,
	what: unknown,
	on: unknown
): RoomState {
	const share = FOLLOW_SHARES.find((one) => one === what);
	if (!share || typeof on !== 'boolean' || on === shares(room, memberId, share)) return room;
	if (!followingAllowed(room) || !memberOf(room, memberId)?.seatId) return room;
	const all = current(room)?.shares;
	return change(room, { shares: { ...all, [memberId]: { ...all?.[memberId], [share]: on } } });
}

/** A player who may be followed now: seated, not running the game, and they said yes. */
function followable(room: RoomState, memberId: string): Seated | undefined {
	const player = memberOf(room, memberId);
	if (!player?.seatId || isOver(room) || !followingAllowed(room)) return undefined;
	if (!current(room)!.agreed.includes(memberId) || isStorytellersOwn(room, memberId))
		return undefined;
	return { ...player, seatId: player.seatId };
}

/** Whether this member only watches: no seat, no Grim view and not running the game. */
function watches(room: RoomState, memberId: string): boolean {
	const member = memberOf(room, memberId);
	return (
		!!member &&
		member.seatId === undefined &&
		!grimViewersOf(room).includes(memberId) &&
		!isStorytellersOwn(room, memberId)
	);
}

const startsOf = (room: RoomState, memberId: string): Follow[] =>
	current(room)?.follows.filter((f) => f.follower === memberId) ?? [];

/** The seats this member may choose to follow now: only the first choice's once there is one. */
export function mayFollow(room: RoomState, memberId: string): SeatId[] {
	if (!followingAllowed(room) || !watches(room, memberId)) return [];
	const starts = startsOf(room, memberId);
	if (starts.length >= MOST_STARTS || starts.some((f) => f.refused)) return [];
	return (starts.length ? [starts[0].player] : current(room)!.agreed).flatMap((id) => {
		const player = followable(room, id);
		return player ? [player.seatId] : [];
	});
}

/** The player this member would follow in `seatId`, if they may. */
export function playerToFollow(
	room: RoomState,
	memberId: string,
	seatId: unknown
): string | undefined {
	if (followedBy(room, memberId)) return undefined;
	const seat = mayFollow(room, memberId).find((id) => id === seatId);
	return seat && room.members.find((m) => m.seatId === seat)?.memberId;
}

/** Someone watching follows the player in this seat, as they confirmed. */
export function follow(room: RoomState, memberId: string, seatId: unknown, now: number): RoomState {
	const player = playerToFollow(room, memberId, seatId);
	if (!player) return room;
	const name = memberOf(room, memberId)?.name;
	const start: Follow = { follower: memberId, ...(name && { name }), player, since: now };
	const { follows } = settleFollowing(room, now).following!;
	return settleReading(change(room, { follows: [...follows, start] }), now);
}

/** Ends the follows `over` says are, of those still going on. */
function end(
	room: RoomState,
	now: number,
	over: (follow: Follow) => boolean,
	refused = false
): RoomState {
	const follows = current(room)?.follows ?? [];
	const isEnding = (f: Follow) => f.until === undefined && over(f);
	if (!follows.some(isEnding)) return room;
	const ended = change(room, {
		follows: follows.map((f) =>
			isEnding(f) ? { ...f, until: now, ...(refused && { refused }) } : f
		)
	});
	return settleReading(ended, now);
}

/** They stop following; the player stays the only one they may follow in this game. */
export const stopFollowing = (room: RoomState, memberId: string, now: number): RoomState =>
	end(room, now, (f) => f.follower === memberId);

/** A player sends one follower away, for the rest of the game. */
export const refuseFollower = (
	room: RoomState,
	player: string,
	follower: unknown,
	now: number
): RoomState => end(room, now, (f) => f.player === player && f.follower === follower, true);

/**
 * Ends every follow that may not go on, for good: taking the seat or the yes back later doesn't
 * start it again. An earlier game's following goes. For each change to the room (worker/room.ts).
 */
export function settleFollowing(room: RoomState, now: number): RoomState {
	if (room.following && !current(room)) {
		const { following: _over, ...rest } = room;
		void _over;
		return rest;
	}
	return settleReading(
		end(room, now, (f) => !mayGoOn(room, f)),
		now
	);
}

const reading = ({ reads }: Follow): boolean =>
	!!reads?.length && reads.at(-1)!.until === undefined;

/** Each follower starts or stops reading private messages as their player chose, and as they stop. */
function settleReading(room: RoomState, now: number): RoomState {
	const follows = current(room)?.follows ?? [];
	const may = (f: Follow) => f.until === undefined && shares(room, f.player, 'messages');
	if (!follows.some((f) => reading(f) !== may(f))) return room;
	return change(room, {
		follows: follows.map((f) => {
			if (reading(f) === may(f)) return f;
			const reads = f.reads ?? [];
			return {
				...f,
				reads: may(f)
					? [...reads, { since: now }]
					: [...reads.slice(0, -1), { ...reads.at(-1)!, until: f.until ?? now }]
			};
		})
	});
}

/** The player of a follow that may go on: they may be followed, and their follower only watches. */
function mayGoOn(room: RoomState, { follower, player }: Follow): Seated | undefined {
	return watches(room, follower) ? followable(room, player) : undefined;
}

/**
 * Whom this member follows now, if anyone: not while they have a seat or Grim view, nor once the
 * player takes back their yes, loses their seat or the game is over.
 */
export function followedBy(room: RoomState, memberId: string): Followed | undefined {
	const now = startsOf(room, memberId).find((f) => f.until === undefined);
	const player = now && mayGoOn(room, now);
	return player ? { ...player, since: now.since } : undefined;
}

/** Who follows `memberId` now, by member id: those who get `what` of theirs, when it is named. */
export function followersOf(room: RoomState, memberId: string, what?: FollowShare): string[] {
	if (what && !shares(room, memberId, what)) return [];
	return (current(room)?.follows ?? [])
		.filter((f) => f.player === memberId && f.until === undefined && mayGoOn(room, f))
		.map((f) => f.follower);
}

/** The player whose private talks, or the Rooms they go to, this member is taken along into. */
export function goesAlongWith(
	room: RoomState,
	memberId: string,
	into: 'talks' | 'rooms'
): string | undefined {
	const player = followedBy(room, memberId)?.memberId;
	return player !== undefined && shares(room, player, into) ? player : undefined;
}

/** Who followed whom in this game and who does now, as everyone is told. */
export function followsSeen(room: RoomState): FollowSeen[] {
	return (current(room)?.follows ?? []).map((f) => {
		const { follower, player, since, until, reads } = f;
		const name = memberOf(room, follower)?.name ?? f.name;
		const seatId = until === undefined ? mayGoOn(room, f)?.seatId : undefined;
		return {
			follower,
			player,
			since,
			...(name && { name }),
			...(seatId && { seatId }),
			...(until !== undefined && { until }),
			...(reads && { reads })
		};
	});
}

/** The followed seats, for a display that shows no names. A follower who is away still counts. */
export const followedSeats = (follows: readonly FollowSeen[]): SeatId[] => [
	...new Set(follows.flatMap((f) => f.seatId ?? []))
];

/** Another person runs the game: it is theirs to allow. Whom each one chose stays. */
export function withoutFollowing(room: RoomState): RoomState {
	return setFollowing(room, false);
}

/** What a follower is sent of the player's own view: each part named here, and nothing else. */
function followedView(room: RoomState, player: Followed, follower: string): FollowedView {
	const { memberId, seatId, name, since } = player;
	const view: FollowedView = {
		memberId,
		seatId,
		since,
		shares: FOLLOW_SHARES.filter((what) => shares(room, memberId, what))
	};
	if (name !== undefined) view.name = name;
	const role = memberRole(room, memberId);
	if (role) view.role = role;
	const roleUntil = memberRoleUntil(room, memberId);
	if (roleUntil !== undefined) view.roleUntil = roleUntil;
	const nightInfo = nightInfoPlayerView(room, memberId);
	if (nightInfo) view.nightInfo = nightInfo;
	const nominationVote = nominationVoteView(room, seatId);
	if (nominationVote) view.nominationVote = nominationVote;
	const stats = statsOfMember(room, player);
	if (stats) view.stats = stats;
	// Only what was written while the two knew a follower read along.
	const reads = startsOf(room, follower).flatMap((f) => (f.since === since ? (f.reads ?? []) : []));
	const messages = shares(room, memberId, 'messages')
		? ownChat(room, memberId).filter(({ at }) =>
				reads.some((read) => at >= read.since && at <= (read.until ?? at))
			)
		: [];
	if (messages.length) view.messages = messages;
	return view;
}

/** What following adds to one device's view. */
export function followView(
	room: RoomState,
	memberId: string
): Pick<PlayerView, 'follows' | 'following' | 'mayFollow' | 'followers' | 'followerShares'> {
	const follows = followsSeen(room);
	const player = followedBy(room, memberId);
	const choices = player ? [] : mayFollow(room, memberId);
	const asked = followingAllowed(room) && !isOver(room) && !!memberOf(room, memberId)?.seatId;
	return {
		...(follows.length && { follows }),
		...(player && { following: followedView(room, player, memberId) }),
		...(choices.length && { mayFollow: choices }),
		...(asked && {
			followers: current(room)!.agreed.includes(memberId),
			followerShares: FOLLOW_SHARES.filter((what) => shares(room, memberId, what))
		})
	};
}
