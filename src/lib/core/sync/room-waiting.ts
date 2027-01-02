/**
 * The waiting room (M165; Trevor, 2026-12-23: "Create waiting room, so storytellers can decide if
 * they want to let ppl in"): while it is on, someone new to the room waits outside it until the
 * Storyteller lets them in. People waiting are not members, so nothing that goes to the room's
 * members, or counts them, reaches or includes them; they are told of each other, who runs the
 * room, its game's name and how many people are in it, and nothing else. They have a call of
 * their own (worker/room-waiting.ts), which the Storyteller can step into.
 */
import type { LobbyPerson } from './room-lobby.ts';
import { numberedNames } from './room-names.ts';
import { join, MAX_MEMBERS } from './room-presence.ts';
import { isRemoved, removeMember } from './room-removed.ts';
import type { RoomMember, RoomState } from './room.ts';
import { newVoiceState, type Communication, type VoiceState } from './room-voice.ts';

/** The first `ROOM_PROTOCOL` whose app has a waiting room's screen; an older one updates first. */
export const WAITING_PROTOCOL = 3;

/** The waiting room, as the room stores it. */
export interface RoomWaiting {
	/** The Storyteller's own choice; without one it is on while the room is in Public games. */
	on?: boolean;
	/** The room is in Public games. */
	listed?: true;
	/** Everyone who asked to come in, first come first, until they are let in or turned away. */
	people?: RoomMember[];
	/** The member whose device holds the room's host key, for their name before any game. */
	host?: string;
	/**
	 * Members who were in the room when it turned public and haven't shown since that they may be in
	 * a public one: they are asked what a newcomer is (worker/room-listing.ts).
	 */
	unasked?: string[];
}

/** What the Storyteller's device sends about its waiting room. */
export type WaitingHostMessage =
	/** Turns it on or off; turning it off lets in everyone waiting. */
	| { type: 'waiting-room'; on: boolean }
	/** Lets in one person waiting, or with no `memberId` everyone. */
	| { type: 'waiting-let-in'; memberId?: string }
	/** Turns one away; they may ask again. */
	| { type: 'waiting-turn-away'; memberId: string }
	/** Turns one away until they are unblocked or a new game starts (room-removed.ts). */
	| { type: 'waiting-block'; memberId: string }
	/** The Storyteller steps into the waiting room, or back out of it. */
	| { type: 'waiting-enter'; on: boolean }
	/** A message for the waiting room's call, as a `voice-` message is for the room's own. */
	| { type: 'waiting-voice'; message: unknown };

/** What the Storyteller's device sees of its waiting room. */
export interface WaitingHostView {
	type: 'waiting';
	on: boolean;
	/** Those waiting now, first come first. */
	people: LobbyPerson[];
	/** The Storyteller is in it now. */
	inside?: true;
}

/** The game a room plays, by its name, or by the id of one the app brings. */
export interface WaitingGame {
	id?: string;
	name?: string;
}

/** What someone waiting sees: never the board, the script, the table's chat, or who is inside. */
export interface WaitingView {
	type: 'waiting-view';
	/** This person's own id, and what they said of themselves. */
	me: RoomMember;
	people: LobbyPerson[];
	/** Who lets them in, once the room knows their name. */
	storyteller?: Omit<LobbyPerson, 'id'>;
	game?: WaitingGame;
	/** How many people are in the room. */
	here: number;
	/** The Storyteller is in the waiting room now, so they can talk aloud. */
	inside?: true;
}

export function waitingOn(room: RoomState): boolean {
	return room.waiting?.on ?? room.waiting?.listed ?? false;
}

const peopleOf = (room: RoomState): RoomMember[] => room.waiting?.people ?? [];

export function isWaiting(room: RoomState, memberId: string): boolean {
	return peopleOf(room).some((m) => m.memberId === memberId);
}

/** The room with this change to its waiting room; a key set to undefined goes. */
function withWaiting(room: RoomState, change: Partial<RoomWaiting>): RoomState {
	const waiting: RoomWaiting = { ...room.waiting, ...change };
	for (const key of Object.keys(waiting) as (keyof RoomWaiting)[])
		if (waiting[key] === undefined) delete waiting[key];
	return { ...room, waiting };
}

const withPeople = (room: RoomState, people: RoomMember[]): RoomState =>
	withWaiting(room, { people: people.length ? people : undefined });

/** Whether someone saying hello waits: new to the room, while the waiting room is on. */
export function mustWait(room: RoomState, memberId: string): boolean {
	return waitingOn(room) && !room.members.some((m) => m.memberId === memberId);
}

/**
 * Puts someone in the waiting room; `null` when it is full. A full one first lets go of those
 * whose phone is not connected (`present`).
 */
export function putWaiting(
	room: RoomState,
	memberId: string,
	present: ReadonlySet<string>
): RoomState | null {
	if (isWaiting(room, memberId)) return room;
	let people = peopleOf(room);
	if (people.length >= MAX_MEMBERS) people = people.filter((m) => present.has(m.memberId));
	if (people.length >= MAX_MEMBERS) return null;
	return withPeople(room, [...people, { memberId }]);
}

/** They left, or were turned away. */
export function dropWaiting(room: RoomState, memberId: unknown): RoomState {
	const people = peopleOf(room).filter((m) => m.memberId !== memberId);
	return people.length === peopleOf(room).length ? room : withPeople(room, people);
}

/** Turns someone away for good, as Block does to a member (`removeMember`). */
export function blockWaiting(room: RoomState, memberId: string): RoomState {
	if (!isWaiting(room, memberId) || isRemoved(room, memberId)) return room;
	const { removed } = removeMember(waitingAsRoom(room), memberId);
	return { ...dropWaiting(room, memberId), removed };
}

/**
 * Lets `ids` in: they are members now, with the name and look they gave while waiting. Anyone
 * there is no space for goes on waiting.
 */
export function letIn(
	room: RoomState,
	ids: readonly string[],
	present: ReadonlySet<string>
): { room: RoomState; joined: string[] } {
	let next = room;
	const joined: string[] = [];
	for (const person of peopleOf(room)) {
		if (!ids.includes(person.memberId)) continue;
		const roomier = join(next, person.memberId, present);
		if (!roomier) break;
		const members = roomier.members.map((m) =>
			m.memberId === person.memberId ? { ...person, ...m } : m
		);
		next = dropWaiting({ ...roomier, members }, person.memberId);
		joined.push(person.memberId);
	}
	return { room: next, joined };
}

export function setWaitingRoom(room: RoomState, on: unknown): RoomState {
	return typeof on !== 'boolean' || room.waiting?.on === on ? room : withWaiting(room, { on });
}

/** A resting room's (unfinished-game.ts): on if it was, with nobody in it, and off Public games. */
export const waitingAtRest = (room: RoomState): RoomWaiting => ({
	on: waitingOn(room),
	...(room.waiting?.host && { host: room.waiting.host }),
	...(room.waiting?.unasked && { unasked: room.waiting.unasked })
});

/** The room went on Public games, or came off. */
export function setListed(room: RoomState, listed: boolean): RoomState {
	if ((room.waiting?.listed ?? false) === listed) return room;
	return withWaiting(room, { listed: listed || undefined });
}

/** The room turned public: everyone in it or waiting is asked, but those who may be there already. */
export function askEveryone(room: RoomState, adults: ReadonlySet<string>): RoomState {
	const ids = [...room.members, ...peopleOf(room)].map((m) => m.memberId);
	const unasked = ids.filter((id) => !adults.has(id));
	return withWaiting(room, { unasked: unasked.length ? unasked : undefined });
}

export const isUnasked = (room: RoomState, memberId: string): boolean =>
	!!room.waiting?.unasked?.includes(memberId);

/** The room as Public games shows it: whoever is unasked has a seat there, but no name. */
export function withoutUnaskedNames(room: RoomState): RoomState {
	if (!room.waiting?.unasked) return room;
	const seats = new Set<string>();
	const members = room.members.map((member) => {
		if (!isUnasked(room, member.memberId)) return member;
		if (member.seatId) seats.add(member.seatId);
		const { name: _name, ...rest } = member;
		void _name;
		return rest;
	});
	const table = room.public && {
		...room.public,
		seats: room.public.seats.map((seat) =>
			seats.has(seat.seatId) ? { ...seat, playerName: undefined } : seat
		)
	};
	return { ...room, members, ...(table && { public: table }) };
}

/** They may be here, or the room is private again. */
export function noLongerUnasked(room: RoomState, memberId: string): RoomState {
	if (!isUnasked(room, memberId)) return room;
	const left = room.waiting!.unasked!.filter((id) => id !== memberId);
	return withWaiting(room, { unasked: left.length ? left : undefined });
}

/** This member's device holds the host key. */
export function setWaitingHost(room: RoomState, memberId: string): RoomState {
	return room.waiting?.host === memberId ? room : withWaiting(room, { host: memberId });
}

/**
 * The people waiting as a room of their own, for the rules written for a room's members: its
 * names, looks and call. It holds nothing of the real room but who may not show a picture.
 */
export function waitingAsRoom(room: RoomState): RoomState {
	const picture = storytellerOf(room)?.picture;
	return {
		hostKeyHash: room.hostKeyHash,
		members: peopleOf(room),
		lobby: { open: true, place: 'online' },
		...(room.pictures ? { pictures: room.pictures } : {}),
		...(room.removed ? { removed: room.removed } : {}),
		...(picture ? { public: { seats: [], storyteller: { picture } } as never } : {})
	};
}

/** `room` with a change to one of the people waiting, made by a rule for a room's members. */
export function changeWaiting(room: RoomState, change: (as: RoomState) => RoomState): RoomState {
	const as = waitingAsRoom(room);
	const next = change(as);
	return next === as ? room : withPeople(room, next.members);
}

/** Who runs the room, by the name its people know them by. */
function storytellerOf(room: RoomState): Omit<LobbyPerson, 'id'> | undefined {
	const ids = [room.lobby?.storyteller, room.waiting?.host];
	const member = ids.flatMap(
		(id) => room.members.find((m) => m.memberId === id && m.name) ?? []
	)[0];
	const name = room.public?.storytellerName ?? member?.name;
	if (!name) return undefined;
	const picture = room.public?.storyteller?.picture ?? member?.picture;
	return {
		name,
		...(member?.avatar ? { avatar: member.avatar } : {}),
		...(picture ? { picture } : {})
	};
}

/** Those waiting with their phone connected now; one with no name yet isn't shown. */
function waitingPeople(room: RoomState, present: ReadonlySet<string>): LobbyPerson[] {
	const as = waitingAsRoom(room);
	const numbered = numberedNames(as, present);
	return as.members.flatMap(({ memberId: id, name, avatar, picture }) =>
		name && present.has(id)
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

export function waitingHostView(
	room: RoomState,
	present: ReadonlySet<string>,
	inside: boolean
): WaitingHostView {
	return {
		type: 'waiting',
		on: waitingOn(room),
		people: waitingPeople(room, present),
		...(inside ? { inside: true } : {})
	};
}

/** `present`: who waits now; `members`: whose phone is in the room now. */
export function waitingView(
	room: RoomState,
	memberId: string,
	present: ReadonlySet<string>,
	members: ReadonlySet<string>,
	inside: boolean,
	game?: WaitingGame
): WaitingView {
	const storyteller = storytellerOf(room);
	return {
		type: 'waiting-view',
		me: peopleOf(room).find((m) => m.memberId === memberId) ?? { memberId },
		people: waitingPeople(room, present),
		here: room.members.filter((m) => m.name && members.has(m.memberId)).length,
		...(storyteller ? { storyteller } : {}),
		...(game?.id || game?.name ? { game } : {}),
		...(inside ? { inside: true } : {})
	};
}

const WAITING_COMMUNICATION: Communication = {
	day: { voice: 'open', video: 'open', chat: 'open', private: 'none' },
	night: { voice: 'open', video: 'open', chat: 'open', private: 'none' },
	chatOnMove: 'forget',
	spectatorChat: false,
	spectatorVoice: false,
	spectatorVideo: false,
	storyteller: { inPerson: 'two-way', online: 'two-way' }
};

/**
 * The waiting room's call: typed chat always, and voice and cameras only while the Storyteller
 * is in it, so strangers are never on camera with nobody watching.
 */
export function waitingCall(inside: boolean): VoiceState {
	return {
		...newVoiceState(),
		communication: WAITING_COMMUNICATION,
		storytellerPrivate: true,
		...(inside ? {} : { noVoice: true, noVideo: true })
	};
}
