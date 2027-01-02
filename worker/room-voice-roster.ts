/** Who is in a room's call, read from the room: order, names, seats and pictures. */
import { everyTown, severalTowns } from '../src/lib/core/sync/room-game-towns.ts';
import { storytellerId } from '../src/lib/core/sync/room-storytellers.ts';
import {
	avoids,
	coStoryteller,
	STORYTELLER,
	type VoiceMember
} from '../src/lib/core/sync/room-voice.ts';
import { goesAlongWith } from '../src/lib/core/sync/room-follow.ts';
import { talkPart } from '../src/lib/core/sync/nomination-talk.ts';
import { nominationVoteHostView } from '../src/lib/core/sync/room-nomination-vote.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import { partySeats } from '../src/lib/core/sync/room-party.ts';
import { streamedTable } from '../src/lib/core/stream/stream-table.ts';

/**
 * Everyone in the room, as its call sees them. In a party game (no Storyteller) its players are
 * the ones seated, by their place at the table; before any game (room-lobby.ts) everyone with a
 * name is, together at one table; otherwise those with a seat on the board, each in their town
 * (`place`) when there are several.
 */
export function rosterOf(room: RoomState): VoiceMember[] {
	const party = partySeats(room);
	if (party) {
		return room.members.map(({ memberId }) => {
			const player = party.get(memberId);
			return { memberId, seated: player !== undefined, ...player };
		});
	}
	if (room.lobby?.open)
		return room.members.map(({ memberId, name, channel }) => ({
			memberId,
			seated: !!name,
			...channel
		}));
	if (severalTowns(room) && room.seenFrom === undefined) return everyTown(room).flatMap(rosterOf);
	const seats = room.public?.seats ?? [];
	const order = new Map(seats.map((seat, i) => [seat.seatId, i]));
	const town = room.seenFrom;
	const here = room.members.filter((m) => town === undefined || (m.inTown ?? 0) === town);
	return here.map((m) => {
		const seat = m.seatId === undefined ? undefined : order.get(m.seatId);
		const along = goesAlongWith(room, m.memberId, 'talks');
		const alongRooms = goesAlongWith(room, m.memberId, 'rooms');
		const dead = seat !== undefined && seats[seat].dead;
		return {
			memberId: m.memberId,
			seated: m.seatId !== undefined,
			...(seat !== undefined && { seat, seatId: m.seatId }),
			...(dead && { dead: true as const }),
			...(town !== undefined && { place: town }),
			...(along !== undefined && { along }),
			...(alongRooms !== undefined && { alongRooms })
		};
	});
}

/** Everyone in the room by speaker id, connected or not. */
export const speakersOf = (room: RoomState): string[] => [
	STORYTELLER,
	...(room.coStorytellers ?? []).map(({ keyHash }) => coStoryteller(storytellerId(keyHash))),
	...room.members.map((m) => m.memberId)
];

export function namesOf(room: RoomState): Record<string, string> {
	const names: Record<string, string> = { [STORYTELLER]: 'Storyteller' };
	for (const { keyHash, name } of room.coStorytellers ?? [])
		names[coStoryteller(storytellerId(keyHash))] = name ?? 'Storyteller';
	for (const member of room.members) if (member.name) names[member.memberId] = member.name;
	return names;
}

/** The colour each speaker picked for their name, by speaker id, for those who picked one. */
function coloursOf(room: RoomState): Record<string, string> {
	const colours: Record<string, string> = {};
	if (room.storytellerNameColour) colours[STORYTELLER] = room.storytellerNameColour;
	for (const { memberId, nameColour } of room.members)
		if (nameColour) colours[memberId] = nameColour;
	return colours;
}

/**
 * Where each seated speaker sits, so a device can put their face on their seat: the board's seat
 * id, or in a party game the seat's number. Before any game, and while a party game gathers its
 * players, each person is their own seat.
 */
export function seatsOf(room: RoomState): Record<string, string> {
	const seats: Record<string, string> = {};
	const party = partySeats(room);
	if (party) {
		for (const [memberId, { seat }] of party)
			seats[memberId] = seat === undefined ? memberId : String(seat);
		return seats;
	}
	for (const { memberId, seatId, name } of room.members) {
		if (seatId) seats[memberId] = seatId;
		else if (room.lobby?.open && name) seats[memberId] = memberId;
	}
	return seats;
}

/** Each speaker's own picture, by hash: a member's, and the Storyteller's from the table. */
function picturesOf(room: RoomState): Record<string, string> {
	const pictures: Record<string, string> = {};
	const storyteller = room.public?.storyteller?.picture;
	if (storyteller) pictures[STORYTELLER] = storyteller;
	for (const member of room.members) if (member.picture) pictures[member.memberId] = member.picture;
	return pictures;
}

/** The room as `viewer` may know it: without whoever they are kept from (a voice channel's blocks). */
function metBy(room: RoomState, viewer: string): RoomState {
	const roster = rosterOf(room);
	const members = room.members.filter(({ memberId }) => !avoids(roster, viewer, memberId));
	return members.length === room.members.length ? room : { ...room, members };
}

/** How each speaker shows on `viewer`'s device: their name and its colour, picture and seat. */
export function shownOf(room: RoomState, viewer: string) {
	const met = metBy(room, viewer);
	return {
		names: namesOf(met),
		colours: coloursOf(met),
		pictures: picturesOf(met),
		seats: seatsOf(met)
	};
}

/**
 * What of the room decides who hears whom: its members, their seats and names, and whose
 * nomination is open and its part (the Storyteller may mute the rest for it, room-voice-moderation.ts). A seat
 * taken after joining the call must reach the call too (Trevor, 2026-12-17: the Storyteller saw
 * only their own camera, a player saw both). So does a new game, or its end.
 */
export function voiceRosterKey(room: RoomState): string {
	if (severalTowns(room) && room.seenFrom === undefined)
		return JSON.stringify(everyTown(room).map(voiceRosterKey));
	const vote = nominationVoteHostView(room);
	return JSON.stringify([
		rosterOf(room),
		namesOf(room),
		coloursOf(room),
		picturesOf(room),
		seatsOf(room),
		vote && !vote.outcome && [vote.nominator, vote.nominee, talkPart(vote)],
		// A new game, Game over or a new Storyteller device changes what is recorded
		// (room-record.ts followRecordGame).
		room.gameId,
		room.ended?.gameId,
		room.hostKeyHash,
		// The same people playing a game with no Storyteller again: another game to stream.
		room.party?.game?.gameId,
		// So is an open table, and putting it away ends its stream.
		streamedTable(room),
		// The board's night stops a stream even before the call's own phase does.
		room.public?.now?.kind === 'night',
		// A slow game came to the table, or its chat has gone since it ended.
		keepsPrivateChat(room)
	]);
}
