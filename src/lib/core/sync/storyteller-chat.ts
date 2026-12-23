/**
 * The Storyteller chat both ways (Trevor, 2026-12-17: he picked "Yes, as a two-way chat"; "Chat
 * directionality is a game rule, that may depend if the game is in person or not"). The game's
 * `communication` part says, for a game at a table and one played online, whether players'
 * messages to the Storyteller are one-way or a chat; the Storyteller's app tells the room which
 * holds now. Two-way, the Storyteller writes too, each phone sees its own chat, and both sides
 * reply to, react to and edit lines. One-way, it is as before (room-messages.ts).
 */
import { pinnedLine } from './chat-lines.ts';
import { cleanReaction } from './room-chat.ts';
import { addMessage, cleanMessage, readMessages, type PlayerMessage } from './room-messages.ts';
import type { ClientMessage } from './room-protocol.ts';
import { STORYTELLER, type Communication } from './room-voice.ts';
import type { RoomState } from './room.ts';

/** Whether the game's Storyteller chat goes both ways, played `online` or at a table. */
export function twoWay(rules: Communication, online: boolean): boolean {
	return rules.storyteller[online ? 'online' : 'inPerson'] === 'two-way';
}

/** The Storyteller's app says which way the chat goes now. */
export function setTwoWay(room: RoomState, on: unknown): RoomState {
	if (on === true) return room.storytellerTwoWay ? room : { ...room, storytellerTwoWay: true };
	if (on !== false || !room.storytellerTwoWay) return room;
	const { storytellerTwoWay: _off, ...rest } = room;
	void _off;
	return rest;
}

/** The Storyteller writes to `memberId`: two-way only, to someone in the room. */
export function storytellerMessage(
	room: RoomState,
	memberId: unknown,
	raw: unknown,
	at: number,
	id: string,
	replyTo?: unknown
): RoomState {
	if (!room.storytellerTwoWay || typeof memberId !== 'string') return room;
	if (!room.members.some((m) => m.memberId === memberId)) return room;
	return addMessage(room, memberId, raw, at, id, { replyTo, fromStoryteller: true });
}

/** Whether `by` wrote `message`. */
function wrote(message: PlayerMessage, by: string): boolean {
	return by === STORYTELLER
		? !!message.fromStoryteller
		: message.memberId === by && !message.fromStoryteller;
}

/** Whether `by` may see `message`: the Storyteller always, a player only their own chat, two-way. */
function sees(room: RoomState, message: PlayerMessage, by: string): boolean {
	return by === STORYTELLER || (!!room.storytellerTwoWay && message.memberId === by);
}

function changed(
	room: RoomState,
	id: unknown,
	step: (message: PlayerMessage) => PlayerMessage | undefined
): RoomState {
	const all = room.messages ?? [];
	const i = all.findIndex((m) => m.id === id);
	const next = i < 0 ? undefined : step(all[i]);
	return next ? { ...room, messages: all.with(i, next) } : room;
}

/** `by` changes their own message `id` to say `raw`; its old words go into its history. */
export function editMessage(
	room: RoomState,
	by: string,
	id: unknown,
	raw: unknown,
	at: number
): RoomState {
	const text = cleanMessage(raw);
	return changed(room, id, (message) => {
		if (!text || text === message.text || !wrote(message, by) || !sees(room, message, by))
			return undefined;
		const history = [...(message.history ?? []), { text: message.text, at }];
		return { ...message, text, history };
	});
}

/** `by` adds (`on`) or takes back a reaction to message `id`: two-way only. */
export function reactMessage(
	room: RoomState,
	by: string,
	id: unknown,
	rawEmoji: unknown,
	on: unknown
): RoomState {
	const emoji = cleanReaction(rawEmoji);
	if (!emoji || typeof on !== 'boolean' || !room.storytellerTwoWay) return room;
	return changed(room, id, (message) => {
		if (!sees(room, message, by)) return undefined;
		const had = message.reactions?.[emoji] ?? [];
		if (had.includes(by) === on) return undefined;
		const who = on ? [...had, by] : had.filter((w) => w !== by);
		const reactions = { ...message.reactions, [emoji]: who };
		if (!who.length) delete reactions[emoji];
		return { ...message, reactions };
	});
}

/** `by` pins (`on`) or unpins message `id`: two-way only. */
export function pinMessage(room: RoomState, by: string, id: unknown, on: unknown): RoomState {
	if (typeof on !== 'boolean' || !room.storytellerTwoWay) return room;
	return changed(room, id, (message) =>
		sees(room, message, by) && !!message.pinned !== on ? pinnedLine(message, on) : undefined
	);
}

/** What a player's phone gets of their own chat: all of it two-way, nothing one-way. */
export function ownChat(room: RoomState, memberId: string): PlayerMessage[] {
	if (!room.storytellerTwoWay) return [];
	return (room.messages ?? [])
		.filter((m) => m.memberId === memberId)
		.map(({ read: _read, ...message }) => {
			void _read;
			return message;
		});
}

/**
 * A Storyteller chat message from `by` (the Storyteller, or a player's member id): the room as it
 * becomes, or `undefined` for any other message. A player's own new message is
 * room-messages.ts `sendMessage`, which answers the phone.
 */
export function deskMessage(
	room: RoomState,
	by: string,
	message: ClientMessage,
	at: number,
	id: string
): RoomState | undefined {
	switch (message.type) {
		case 'message-edit':
			return editMessage(room, by, message.id, message.text, at);
		case 'message-react':
			return reactMessage(room, by, message.id, message.emoji, message.on);
		case 'message-pin':
			return pinMessage(room, by, message.id, message.on);
	}
	if (by !== STORYTELLER) return undefined;
	switch (message.type) {
		case 'storyteller-message':
			return storytellerMessage(room, message.memberId, message.text, at, id, message.replyTo);
		case 'storyteller-two-way':
			return setTwoWay(room, message.on);
		case 'read-messages':
			return readMessages(room, message.ids);
	}
	return undefined;
}
