/**
 * A Storyteller who is gone while their game goes on: the room keeps the grimoire, sent to nobody,
 * and once they have been away long enough someone who is only watching may offer to run it. The
 * room and the game are theirs once most of the seated players agree. The Storyteller opening the
 * game again ends the offer. All of it only when the Storyteller allows it for this game, as
 * whoever takes over sees the whole grimoire:
 *
 * - a game played online in an evening (plan M232), on unless they turn it off: 3 minutes, and
 *   with nobody watching a player may offer, who gives up their seat;
 * - a slow game (plan M198), off unless they turn it on (`SlowGame.standIn`): 3 days.
 */
import { severalTowns } from './room-game-towns.ts';
import type { RoomState } from './room.ts';

/** How long a slow game's Storyteller is away before anyone may offer. */
export const SLOW_AWAY_MS = 3 * 24 * 60 * 60 * 1000;
/** The same in a game played in an evening. */
export const LIVE_AWAY_MS = 3 * 60 * 1000;

/** An offer to run the game, as the room stores it. */
export interface StandIn {
	/** Who offered, by member id. */
	memberId: string;
	/** The seated players who agreed, by member id. */
	agreed: string[];
	/** They offered from a seat, as nobody was watching: it goes once they run the game. */
	seated?: true;
}

/** What the room keeps for it. */
export interface StandInRoom {
	/** When the Storyteller was last here, in a game someone else may run. */
	storytellerLeftAt?: number;
	/** Who offers to run it. */
	standIn?: StandIn;
	/** The game whose grimoire the room has a copy of; without one nobody could go on with it. */
	standInCopy?: string;
}

/** What a player's device sees while its Storyteller has been away too long. */
export interface StandInView {
	/** When the Storyteller's device was last here (epoch ms). */
	since: number;
	/**
	 * How long ago that was as this was sent (ms), in a game played in an evening: the card counts
	 * minutes from it, whatever this device's own clock says. Left out in a slow game.
	 */
	away?: number;
	/**
	 * This device's player may offer: they have a name and no seat, so they know nobody's secret,
	 * or a `seat` to give up when nobody is watching.
	 */
	mayOffer?: true | 'seat';
	/** Someone's offer, how many of the `players` asked agreed and how many must. */
	offer?: {
		name: string;
		agreed: number;
		needed: number;
		players: number;
		/** They are a player, who gives up their seat. */
		seated?: true;
		mine?: true;
	};
	/** This device's player has a seat, so they are asked; and what they said so far. */
	asked?: { agreed: boolean };
	/** Enough players agreed to this device's offer: it may take the room over. */
	take?: true;
}

/**
 * The Storyteller let the players choose someone to run this game while they are away. Not one of
 * several towns: whoever ran one would have them all.
 */
export const allowsStandIn = (room: RoomState) => {
	const { public: table } = room;
	return !severalTowns(room) && !!(table?.slow ? table.slow.standIn : table?.standIn);
};
const awayMs = (room: RoomState) => (room.public?.slow ? SLOW_AWAY_MS : LIVE_AWAY_MS);
const isOver = (room: RoomState) => !!room.ended && room.ended.gameId === room.gameId;

/** No device of the Storyteller's is in the room: noted the first time. */
export function storytellerLeft(room: RoomState, now: number): RoomState {
	const known = room.storytellerLeftAt !== undefined || !allowsStandIn(room);
	return known ? room : { ...room, storytellerLeftAt: now };
}

/** The room got a copy of the grimoire, or a newer one. */
export const withStandInCopy = (room: RoomState): RoomState =>
	!allowsStandIn(room) || isOver(room) || !room.gameId || room.standInCopy === room.gameId
		? room
		: { ...room, standInCopy: room.gameId };

/**
 * The room without its copy of a grimoire nobody may take over any more: the game is over or
 * another, or the Storyteller turned it off. The same room while the copy is still for something.
 */
export function withoutOldCopy(room: RoomState): RoomState {
	const { standInCopy, standIn: _offer, ...rest } = room;
	void _offer;
	if (standInCopy === undefined) return room;
	return allowsStandIn(room) && !isOver(room) && standInCopy === room.gameId ? room : rest;
}

/**
 * A slow game's newest table: its players were told before they joined that someone else may get
 * the grimoire, so a game that began without that never gains it.
 */
export function keepStandInOff(before: RoomState, after: RoomState): RoomState {
	const was = before.gameId === after.gameId ? before.public?.slow : undefined;
	if (!was || was.standIn || !after.public?.slow?.standIn) return after;
	const { standIn: _on, ...slow } = after.public.slow;
	void _on;
	return { ...after, public: { ...after.public, slow } };
}

/** The Storyteller is here: nobody runs the game in their place. */
export function storytellerBack(room: RoomState): RoomState {
	if (room.storytellerLeftAt === undefined && !room.standIn) return room;
	const { storytellerLeftAt: _left, standIn: _offer, ...rest } = room;
	void [_left, _offer];
	return rest;
}

/** Since when the Storyteller has been away for too long; undefined while they haven't. */
function awaySince(room: RoomState, now: number): number | undefined {
	const at = room.storytellerLeftAt;
	if (at === undefined || !allowsStandIn(room) || isOver(room)) return undefined;
	if (room.standInCopy !== room.gameId) return undefined;
	return now - at >= awayMs(room) ? at : undefined;
}

/**
 * When the players are to be told that the Storyteller is away, while that is still to come. A slow
 * game needs no such moment: over days, something else always sends its devices a new view.
 */
export function nextAwayMoment(room: RoomState, now: number): number | undefined {
	if (room.storytellerLeftAt === undefined || room.public?.slow) return undefined;
	const at = room.storytellerLeftAt + LIVE_AWAY_MS;
	return at > now && awaySince(room, at) !== undefined ? at : undefined;
}

const seated = (room: RoomState) => room.members.filter((m) => m.seatId !== undefined);

/** The players asked about an offer: everyone seated but whoever made it. */
const asked = (room: RoomState, offeredBy: string) =>
	seated(room).filter((m) => m.memberId !== offeredBy);

/** More than half of the players asked must agree. */
const needed = (players: number) => Math.floor(players / 2) + 1;

interface LiveOffer extends StandIn {
	name: string;
	/** How many players are asked. */
	players: number;
}

/** The offer, while who made it is still here as they were, and the votes that still count. */
function liveOffer(room: RoomState): LiveOffer | undefined {
	const offer = room.standIn;
	const by = offer && room.members.find((m) => m.memberId === offer.memberId);
	if (!offer || !by?.name || (by.seatId !== undefined && !offer.seated)) return undefined;
	const players = new Set(asked(room, offer.memberId).map((m) => m.memberId));
	const agreed = offer.agreed.filter((id) => players.has(id));
	return { ...offer, name: by.name, agreed, players: players.size };
}

/**
 * Whether this member may offer to run the game: someone watching, or with nobody `present` who
 * watches a player, in a game played in an evening. Someone must be left to agree.
 */
function mayOffer(
	room: RoomState,
	memberId: string,
	present?: ReadonlySet<string>
): true | 'seat' | undefined {
	const me = room.members.find((m) => m.memberId === memberId);
	if (!me?.name || !asked(room, memberId).length) return undefined;
	if (me.seatId === undefined) return true;
	if (room.public?.slow) return undefined;
	const watching = room.members.some(
		(m) => m.seatId === undefined && !!m.name && (!present || present.has(m.memberId))
	);
	return watching ? undefined : 'seat';
}

/** Someone offers to run the game, or takes their offer back; the first offer stands. */
export function offerStandIn(
	room: RoomState,
	memberId: string,
	on: unknown,
	now: number,
	present?: ReadonlySet<string>
): RoomState {
	const offer = liveOffer(room);
	if (on !== true) {
		if (offer?.memberId !== memberId) return room;
		const { standIn: _offer, ...rest } = room;
		void _offer;
		return rest;
	}
	if (offer || awaySince(room, now) === undefined) return room;
	const may = mayOffer(room, memberId, present);
	if (!may) return room;
	return { ...room, standIn: { memberId, agreed: [], ...(may === 'seat' && { seated: true }) } };
}

/** A player agrees to `to` running the game, or takes that back. */
export function agreeStandIn(
	room: RoomState,
	memberId: string,
	to: unknown,
	on: unknown,
	now: number
): RoomState {
	const offer = liveOffer(room);
	if (!offer || offer.name !== to || awaySince(room, now) === undefined) return room;
	if (!asked(room, offer.memberId).some((m) => m.memberId === memberId)) return room;
	if (offer.agreed.includes(memberId) === (on === true)) return room;
	const others = offer.agreed.filter((id) => id !== memberId);
	return {
		...room,
		standIn: { ...room.standIn!, agreed: on === true ? [...others, memberId] : others }
	};
}

/** Whether this member may take the room over now, as enough players agreed. */
export function mayStandIn(room: RoomState, memberId: string | undefined, now: number): boolean {
	const offer = liveOffer(room);
	return (
		!!offer &&
		offer.memberId === memberId &&
		awaySince(room, now) !== undefined &&
		offer.agreed.length >= needed(offer.players)
	);
}

/**
 * The room without whoever takes it over from a seat: their place in the town stays, named, for
 * them to run as the Storyteller, and their device is no longer the one playing it.
 */
export function givesUpSeat(room: RoomState, memberId: string): RoomState {
	if (!room.members.some((m) => m.memberId === memberId && m.seatId !== undefined)) return room;
	return { ...room, members: room.members.filter((m) => m.memberId !== memberId) };
}

/** What `memberId`'s device is told about it; nothing until the Storyteller is away too long. */
export function standInView(
	room: RoomState,
	memberId: string,
	now: number,
	present?: ReadonlySet<string>
): StandInView | undefined {
	const since = awaySince(room, now);
	if (since === undefined || !room.members.some((m) => m.memberId === memberId)) return undefined;
	const offer = liveOffer(room);
	const view: StandInView = { since, ...(!room.public?.slow && { away: now - since }) };
	if (offer) {
		const { name, agreed, players, seated } = offer;
		view.offer = {
			name,
			agreed: agreed.length,
			needed: needed(players),
			players,
			...(seated && { seated }),
			...(offer.memberId === memberId && { mine: true })
		};
		if (asked(room, offer.memberId).some((m) => m.memberId === memberId))
			view.asked = { agreed: agreed.includes(memberId) };
		if (mayStandIn(room, memberId, now)) view.take = true;
	} else {
		const may = mayOffer(room, memberId, present);
		if (may) view.mayOffer = may;
	}
	return view;
}
