/**
 * A room that several Storytellers run together (plan M237), on equal terms (Trevor, 2026-11-03:
 * "totally equal"): each of their devices may do whatever the Storyteller's may. The one whose
 * device opened the room, or was there first, is `RoomState.hostKeyHash`, which names the
 * Storyteller where a room has one, such as the owner of a recording; the others are
 * `coStorytellers`. Each joins through a Room transfer whose answer keeps the one who gave it.
 * The game's log they all change is the room's while they share it (shared-game.ts).
 */
import { parseAvatarId, type AvatarId } from '#lib/core/avatars/index.ts';
import { severalTowns } from './room-game-towns.ts';
import type { RoomState } from './room.ts';

/** How many may run one game: a ring each on the board, and no more hands on it than that. */
export const MAX_STORYTELLERS = 4;
const MAX_NAME = 40;

/** Another Storyteller, as the room stores them. */
export interface CoStoryteller {
	/** SHA-256 (hex) of their device's host key. */
	keyHash: string;
	name?: string;
	avatar?: AvatarId;
	/** When they came: what players wrote to the Storyteller before that stays unread by them. */
	since: number;
}

/** What the room keeps of them. */
export interface StorytellersRoom {
	/** The name of the one `hostKeyHash` is, once the room has others. */
	storytellerName?: string;
	storytellerAvatar?: AvatarId;
	coStorytellers?: CoStoryteller[];
	/** It has had others, so who is the Storyteller now need not have written what one wrote. */
	severalRan?: true;
}

/** A Storyteller as each of their devices sees them. */
export interface StorytellerEntry {
	id: string;
	name?: string;
	avatar?: AvatarId;
	/** Their device is connected now. */
	here?: true;
	/** This device. */
	you?: true;
	/** The seat they have open. */
	at?: string;
	/** The town they have open, past the first (room-game-towns.ts). */
	town?: number;
}

/** Everyone running the room, to each Storyteller's device. */
export interface StorytellersView {
	type: 'storytellers';
	/** In the order they came, so each keeps their colour. */
	list: StorytellerEntry[];
	/**
	 * This device tells the players' devices of the game. One does, as all of them have the same
	 * game, and another takes over as it goes.
	 */
	publishes: boolean;
}

/** A Storyteller's id in the room's messages: part of the hash of their key, never the key. */
export const storytellerId = (keyHash: string): string => keyHash.slice(0, 24);

/** Whether the device with this key's hash is one of the room's Storytellers'. */
export const runsRoom = (room: RoomState, keyHash: string): boolean =>
	keyHash === room.hostKeyHash || !!room.coStorytellers?.some((other) => other.keyHash === keyHash);

/**
 * Several Storytellers run the room, or there are several towns to open (room-game-towns.ts), so
 * the room has the whole of each game for their devices.
 */
export const isShared = (room: RoomState): boolean =>
	!!room.coStorytellers?.length || severalTowns(room);

const nameOf = (name: unknown): string | undefined =>
	(typeof name === 'string' && name.trim().slice(0, MAX_NAME)) || undefined;

/** Everyone running the room, the first one first. */
export function storytellersOf(
	room: RoomState
): Pick<StorytellerEntry, 'id' | 'name' | 'avatar'>[] {
	const { hostKeyHash: keyHash, storytellerName: name, storytellerAvatar: avatar } = room;
	const first = { keyHash, name, avatar };
	return [first, ...(room.coStorytellers ?? [])].map(({ keyHash, name, avatar }) => ({
		id: storytellerId(keyHash),
		...(name && { name }),
		...(avatar && { avatar })
	}));
}

/** Whether `id` is one of the room's Storytellers. */
export const isStoryteller = (room: RoomState, id: string): boolean =>
	storytellersOf(room).some((one) => one.id === id);

/** Whether one more may run the room. */
export const canAddStoryteller = (room: RoomState): boolean =>
	(room.coStorytellers?.length ?? 0) < MAX_STORYTELLERS - 1;

/**
 * Another Storyteller runs the room too. Their own place among the players goes, as they see
 * everyone's characters now (`memberId`, when their device has one).
 */
export function addStoryteller(
	room: RoomState,
	{ keyHash, name, memberId }: { keyHash: string; name?: unknown; memberId?: string },
	now: number
): RoomState {
	if (runsRoom(room, keyHash) || !canAddStoryteller(room)) return room;
	const called = nameOf(name);
	const other: CoStoryteller = { keyHash, since: now, ...(called && { name: called }) };
	return {
		...room,
		members: room.members.filter((m) => m.memberId !== memberId),
		severalRan: true,
		coStorytellers: [...(room.coStorytellers ?? []), other]
	};
}

/** What a Storyteller's device calls its person, and their avatar. */
export function nameStoryteller(
	room: RoomState,
	id: string,
	name: unknown,
	picked?: unknown
): RoomState {
	const called = nameOf(name);
	const avatar = parseAvatarId(picked);
	if (!called) return room;
	if (id === storytellerId(room.hostKeyHash)) {
		if (called === room.storytellerName && avatar === room.storytellerAvatar) return room;
		return { ...room, storytellerName: called, storytellerAvatar: avatar };
	}
	const mine = room.coStorytellers?.find((other) => storytellerId(other.keyHash) === id);
	if (!mine || (mine.name === called && mine.avatar === avatar)) return room;
	const named = { ...mine, name: called, avatar };
	return { ...room, coStorytellers: room.coStorytellers!.map((o) => (o === mine ? named : o)) };
}

/**
 * The room without the Storyteller `id`: they left, or another one took them off. The next one
 * is then the first. The last one can't go, as closing the room is another thing.
 */
export function dropStoryteller(
	room: RoomState,
	id: unknown
): { room: RoomState; keyHash: string } | undefined {
	const { coStorytellers = [], storytellerName: name, storytellerAvatar: avatar, ...rest } = room;
	const all: CoStoryteller[] = [
		{ keyHash: room.hostKeyHash, name, avatar, since: 0 },
		...coStorytellers
	];
	const gone = all.find(({ keyHash }) => storytellerId(keyHash) === id);
	if (!gone || all.length < 2) return undefined;
	const [first, ...others] = all.filter((one) => one !== gone);
	return {
		keyHash: gone.keyHash,
		room: {
			...rest,
			hostKeyHash: first.keyHash,
			...(first.name && { storytellerName: first.name }),
			...(first.avatar && { storytellerAvatar: first.avatar }),
			...(others.length && { coStorytellers: others })
		}
	};
}

/** When this Storyteller came to a game that others ran already; 0 for one there all along. */
export const cameAt = (room: RoomState, id: string): number =>
	room.coStorytellers?.find(({ keyHash }) => storytellerId(keyHash) === id)?.since ?? 0;

/** The seat a device says its Storyteller has open, or undefined for none, or nothing sensible. */
export const storytellerAt = (seatId: unknown): string | undefined =>
	typeof seatId === 'string' && seatId.length > 0 && seatId.length <= 100 ? seatId : undefined;
