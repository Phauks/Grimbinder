/**
 * A slow game whose Storyteller stopped coming (plan M198): it goes on for weeks, so the room
 * keeps its grimoire, sent to nobody, and once the Storyteller has been away for days someone who
 * is only watching may offer to run it. The room and the game are theirs once most of the seated
 * players agree. The Storyteller opening the game again ends the offer. All of it only when the
 * Storyteller allowed it for this game (`SlowGame.standIn`), as whoever takes over sees the
 * whole grimoire.
 */
import type { RoomState } from './room.ts';

/** How long the Storyteller is away before anyone may offer. */
export const STORYTELLER_AWAY_MS = 3 * 24 * 60 * 60 * 1000;

/** An offer to run the game, as the room stores it. */
export interface StandIn {
	/** Who offered, by member id. */
	memberId: string;
	/** The seated players who agreed, by member id. */
	agreed: string[];
}

/** What the room keeps for it. */
export interface StandInRoom {
	/** When a slow game's Storyteller was last here. */
	storytellerLeftAt?: number;
	/** Who offers to run it. */
	standIn?: StandIn;
	/** The game whose grimoire the room has a copy of; without one nobody could go on with it. */
	standInCopy?: string;
}

/** What a player's device sees while its slow game's Storyteller has been away too long. */
export interface StandInView {
	/** When the Storyteller's device was last here (epoch ms). */
	since: number;
	/** This device's player may offer: they have a name and no seat, so they know nobody's secret. */
	mayOffer?: true;
	/** Someone's offer, how many players agreed and how many must. */
	offer?: { name: string; agreed: number; needed: number; mine?: true };
	/** This device's player has a seat, so they are asked; and what they said so far. */
	asked?: { agreed: boolean };
	/** Enough players agreed to this device's offer: it may take the room over. */
	take?: true;
}

/** The Storyteller let the players choose someone to run this game while they are away. */
export const allowsStandIn = (room: RoomState) => !!room.public?.slow?.standIn;
const isOver = (room: RoomState) => !!room.ended && room.ended.gameId === room.gameId;

/**
 * No device of the Storyteller's is in the room: noted the first time, as a slow game goes on
 * without them.
 */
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
 * The Storyteller's newest table: players were told before they joined that someone else may get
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

/** Since when the Storyteller of a slow game has been away for too long; undefined otherwise. */
function awaySince(room: RoomState, now: number): number | undefined {
	const at = room.storytellerLeftAt;
	if (at === undefined || !allowsStandIn(room) || isOver(room)) return undefined;
	if (room.standInCopy !== room.gameId) return undefined;
	return now - at >= STORYTELLER_AWAY_MS ? at : undefined;
}

const seated = (room: RoomState) => room.members.filter((m) => m.seatId !== undefined);

/** More than half of the seated players must agree. */
const needed = (room: RoomState) => Math.floor(seated(room).length / 2) + 1;

/** The offer, while who made it is still here with no seat, and the votes that still count. */
function liveOffer(room: RoomState): (StandIn & { name: string }) | undefined {
	const offer = room.standIn;
	const by = offer && room.members.find((m) => m.memberId === offer.memberId);
	if (!offer || !by?.name || by.seatId !== undefined) return undefined;
	const players = new Set(seated(room).map((m) => m.memberId));
	return { ...offer, name: by.name, agreed: offer.agreed.filter((id) => players.has(id)) };
}

/** Someone watching offers to run the game, or takes their offer back; the first offer stands. */
export function offerStandIn(
	room: RoomState,
	memberId: string,
	on: unknown,
	now: number
): RoomState {
	const offer = liveOffer(room);
	if (on !== true) {
		if (offer?.memberId !== memberId) return room;
		const { standIn: _offer, ...rest } = room;
		void _offer;
		return rest;
	}
	const member = room.members.find((m) => m.memberId === memberId);
	if (offer || !member?.name || member.seatId !== undefined) return room;
	if (awaySince(room, now) === undefined || !seated(room).length) return room;
	return { ...room, standIn: { memberId, agreed: [] } };
}

/** A seated player agrees to `to` running the game, or takes that back. */
export function agreeStandIn(
	room: RoomState,
	memberId: string,
	to: unknown,
	on: unknown,
	now: number
): RoomState {
	const offer = liveOffer(room);
	if (!offer || offer.name !== to || awaySince(room, now) === undefined) return room;
	if (!seated(room).some((m) => m.memberId === memberId)) return room;
	if (offer.agreed.includes(memberId) === (on === true)) return room;
	const others = offer.agreed.filter((id) => id !== memberId);
	return {
		...room,
		standIn: { memberId: offer.memberId, agreed: on === true ? [...others, memberId] : others }
	};
}

/** Whether this member may take the room over now, as enough players agreed. */
export function mayStandIn(room: RoomState, memberId: string | undefined, now: number): boolean {
	const offer = liveOffer(room);
	return (
		!!offer &&
		offer.memberId === memberId &&
		awaySince(room, now) !== undefined &&
		offer.agreed.length >= needed(room)
	);
}

/** What `memberId`'s device is told about it; nothing until the Storyteller is away too long. */
export function standInView(
	room: RoomState,
	memberId: string,
	now: number
): StandInView | undefined {
	const since = awaySince(room, now);
	const me = room.members.find((m) => m.memberId === memberId);
	if (since === undefined || !me) return undefined;
	const offer = liveOffer(room);
	const view: StandInView = { since };
	if (offer) {
		const { name, agreed } = offer;
		const mine = offer.memberId === memberId;
		view.offer = {
			name,
			agreed: agreed.length,
			needed: needed(room),
			...(mine ? { mine } : {})
		};
		if (me.seatId !== undefined) view.asked = { agreed: agreed.includes(memberId) };
		if (mayStandIn(room, memberId, now)) view.take = true;
	} else if (me.name && me.seatId === undefined && seated(room).length) view.mayOffer = true;
	return view;
}
