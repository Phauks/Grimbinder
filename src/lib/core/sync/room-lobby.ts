/**
 * The room before a game (Trevor, 2026-12-22: "A room created before a game should still have
 * video and audio conferencing available ... And someone can become. Sstoryteller"): people
 * gather in it, talk, and one of them may be its Storyteller, before any game is chosen. The
 * device holding the room's host key runs it: whoever opened the room, until someone becomes
 * the Storyteller, whose device takes the key. A game or a party game starting closes the
 * lobby; the Storyteller stays known. Split from `room.ts`.
 */
import type { AvatarId } from '#lib/core/avatars/index.ts';
import type { RoomMember, RoomState } from './room.ts';
import { numberedNames } from './room-names.ts';
import { readTableId } from './room-table.ts';
import { betweenGames } from './room-presence.ts';
import { completeTransfer } from './room-transfer.ts';

/** Where the people in the room are: at one table with their phones, or each in their own place. */
export const ROOM_PLACES = ['phones', 'online'] as const;
export type RoomPlace = (typeof ROOM_PLACES)[number];

/** The room's lobby, as the room stores it. */
export interface RoomLobby {
	/** People wait here now: no game is on. */
	open?: true;
	place: RoomPlace;
	/** The member who is the Storyteller; none until someone becomes it. */
	storyteller?: string;
	/** The member whose device runs the room, so chooses its game. */
	runner?: string;
	/** The member the room was offered to as its Storyteller, until they answer. */
	offered?: string;
	/** The open table its people are at (room-table.ts), by its id; none while there is none. */
	table?: string;
}

/** Someone in the room, as everyone there sees them. */
export interface LobbyPerson {
	/** Their member id, which is their speaker id in the room's call. */
	id: string;
	name: string;
	avatar?: AvatarId;
	picture?: string;
}

/** What every device in the room sees of its lobby. */
export interface LobbyView {
	open?: true;
	place: RoomPlace;
	/** Everyone here with a name, in the order they joined; none while a game is on. */
	people: LobbyPerson[];
	storyteller?: string;
	/** Who chooses the game. */
	runner?: string;
	/** The open table everyone here is at. */
	table?: string;
	/** To its host and the member asked only: who was asked to be the Storyteller. */
	offered?: string;
}

/** A lobby message as it arrives, every field unchecked. */
export type LobbyHostMessage =
	/**
	 * Opens the lobby, or says where its people are now. A game still being played stays, unless
	 * `clear`: the host changes the game, so it leaves the room first. `by` is its own member.
	 */
	| { type: 'lobby'; place: unknown; clear?: true; by?: unknown }
	/** This device's own member is the Storyteller now, or with `null` nobody is. */
	| { type: 'lobby-storyteller'; memberId: unknown }
	/** Asks a member to be the Storyteller, or with `null` takes the question back. */
	| { type: 'lobby-offer'; memberId: unknown }
	/** Puts an open table in the room under this id, or with `null` puts it away. */
	| { type: 'lobby-table'; table: unknown };

export type LobbyPlayerMessage =
	/**
	 * This phone becomes the Storyteller, with the hash of its new host key: when it was asked
	 * to, or when nobody is the Storyteller and no game is on.
	 */
	| { type: 'lobby-become'; keyHash: unknown }
	/** It was asked, and says no. */
	| { type: 'lobby-decline' };

const HASH = /^[0-9a-f]{64}$/;

const named = (room: RoomState, memberId: unknown): RoomMember | undefined =>
	room.members.find((m) => m.memberId === memberId && !!m.name);

/** A game is being played in the room, so no lobby opens over it. */
function playing(room: RoomState): boolean {
	return !!room.party?.game || (!!room.gameId && room.ended?.gameId !== room.gameId);
}

/**
 * The room with its game taken off the table: what belongs to the people in it stays. A phone
 * not here now keeps the game it was in, so it is not taken for part of the next one (Trevor,
 * 2026-12-23: a new game had a seat named for someone who wasn't there).
 */
function cleared(room: RoomState, present?: ReadonlySet<string>): RoomState {
	const { schemaVersion, hostKeyHash, lobby, storytellerBuiltAt, newestBuiltAt, inbox } = room;
	return {
		...(schemaVersion === undefined ? {} : { schemaVersion }),
		hostKeyHash,
		...(room.storytellerName ? { storytellerName: room.storytellerName } : {}),
		...(room.coStorytellers ? { coStorytellers: room.coStorytellers } : {}),
		...(lobby ? { lobby } : {}),
		...(storytellerBuiltAt ? { storytellerBuiltAt } : {}),
		...(newestBuiltAt ? { newestBuiltAt } : {}),
		...(inbox ? { inbox } : {}),
		...(room.removed ? { removed: room.removed } : {}),
		...(room.waiting ? { waiting: room.waiting } : {}),
		members: room.members.map(({ seatId: _seat, ...member }) => {
			void _seat;
			return !present || present.has(member.memberId) ? betweenGames(member) : member;
		})
	};
}

/** The lobby with these changes; a key set to undefined goes. */
function withLobby(room: RoomState, change: Partial<RoomLobby>): RoomState {
	const lobby = { place: 'phones' as RoomPlace, ...room.lobby, ...change };
	for (const key of Object.keys(lobby) as (keyof RoomLobby)[])
		if (lobby[key] === undefined) delete lobby[key];
	return { ...room, lobby };
}

/**
 * The host's message, as the room applies it; anything out of place changes nothing. `present`
 * holds the members whose phone is connected now.
 */
export function lobbyHostMessage(
	room: RoomState,
	message: LobbyHostMessage,
	present?: ReadonlySet<string>
): RoomState {
	switch (message.type) {
		case 'lobby': {
			const place = ROOM_PLACES.find((p) => p === message.place);
			if (!place) return room;
			const runner =
				room.members.find((m) => m.memberId === message.by)?.memberId ?? room.lobby?.runner;
			if (playing(room))
				return message.clear === true
					? withLobby(cleared(room, present), { open: true, place, runner })
					: room;
			if (room.lobby?.open && room.lobby.place === place && room.lobby.runner === runner)
				return room;
			// A party game's lobby with no game yet gives way: its people are here.
			const { party: _party, ...rest } = room;
			void _party;
			return withLobby(rest, { open: true, place, runner });
		}
		case 'lobby-storyteller': {
			if (!room.lobby) return room;
			const storyteller = named(room, message.memberId)?.memberId;
			if (message.memberId !== null && !storyteller) return room;
			return withLobby(room, {
				storyteller,
				offered: undefined,
				...(storyteller ? { runner: storyteller } : {})
			});
		}
		case 'lobby-offer': {
			if (!room.lobby?.open) return room;
			const offered = named(room, message.memberId)?.memberId;
			if (message.memberId !== null && !offered) return room;
			if (offered && offered === room.lobby.storyteller) return room;
			return withLobby(room, { offered });
		}
		case 'lobby-table': {
			const table = readTableId(message.table);
			if (message.table !== null && !table) return room;
			if (!room.lobby?.open || room.lobby.table === table) return room;
			return withLobby(room, { table });
		}
	}
}

/**
 * Whether this phone may become the Storyteller now: it was asked, or nobody is and nobody else
 * was. Only in an open lobby, so a game's grimoire never changes hands this way.
 */
export function mayBecomeStoryteller(room: RoomState, memberId: string): boolean {
	const lobby = room.lobby;
	if (!lobby?.open || !named(room, memberId)) return false;
	return lobby.offered ? lobby.offered === memberId : !lobby.storyteller;
}

/**
 * The phone becomes the Storyteller: its new host key takes the room, as a Room transfer does,
 * and the old one stops working. Undefined when it may not.
 */
export function becomeStoryteller(
	room: RoomState,
	memberId: string,
	keyHash: unknown
): RoomState | undefined {
	if (typeof keyHash !== 'string' || !HASH.test(keyHash)) return undefined;
	if (!mayBecomeStoryteller(room, memberId)) return undefined;
	return withLobby(completeTransfer(room, keyHash), {
		storyteller: memberId,
		runner: memberId,
		offered: undefined
	});
}

/** The phone that was asked says no; from any other, nothing changes. */
export function declineStoryteller(room: RoomState, memberId: string): RoomState {
	return room.lobby?.offered === memberId ? withLobby(room, { offered: undefined }) : room;
}

/** A game starts: the people go to it, and the Storyteller stays known. */
export function closeLobby(room: RoomState): RoomState {
	return room.lobby?.open
		? withLobby(room, { open: undefined, offered: undefined, table: undefined })
		: room;
}

/**
 * Whether this member is the Storyteller's own place in the Room, now that a game with a board
 * is on: they run it from its grimoire, so they are not listed among its players, nor seated.
 * Nobody need have said who the Storyteller is, as with a game started from New game's own
 * screen or a board: it is whoever runs the room (Trevor, 2026-12-28: "I was hosting a game but
 * it said wildheart also had a seat"). In a game the app runs, they play like everyone else.
 */
export function isStorytellersOwn(room: RoomState, memberId: string): boolean {
	const { lobby } = room;
	if (!room.gameId || !lobby || lobby.open || room.public?.appRuns) return false;
	return (lobby.storyteller ?? lobby.runner) === memberId;
}

/** Someone left or was removed: they are no longer the Storyteller, or asked to be. */
export function withoutLobbyMember(room: RoomState): RoomState {
	const here = (id?: string) => (room.members.some((m) => m.memberId === id) ? id : undefined);
	const lobby = room.lobby;
	if (!lobby) return room;
	if (
		here(lobby.storyteller) === lobby.storyteller &&
		here(lobby.offered) === lobby.offered &&
		here(lobby.runner) === lobby.runner
	)
		return room;
	return withLobby(room, {
		storyteller: here(lobby.storyteller),
		offered: here(lobby.offered),
		runner: here(lobby.runner)
	});
}

/** The people in a lobby, the Room's or a party game's: named, and with their phone here now. */
export function lobbyPeople(room: RoomState, present?: ReadonlySet<string>): LobbyPerson[] {
	const numbered = numberedNames(room, present);
	return room.members.flatMap(({ memberId: id, name, avatar, picture }) =>
		name && (!present || present.has(id))
			? [
					{
						id,
						name: numbered[id] ?? name,
						...(avatar ? { avatar } : {}),
						...(picture ? { picture } : {})
					}
				]
			: []
	);
}

/** What a device sees of the lobby: `memberId`'s phone, or with none the host's. */
export function lobbyView(
	room: RoomState,
	present?: ReadonlySet<string>,
	memberId?: string
): LobbyView | undefined {
	const lobby = room.lobby;
	if (!lobby) return undefined;
	const { offered, ...told } = lobby;
	return {
		...told,
		people: lobby.open ? lobbyPeople(room, present) : [],
		...(offered && (memberId === undefined || memberId === offered) ? { offered } : {})
	};
}
