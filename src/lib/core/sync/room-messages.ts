/**
 * The Storyteller chat: each player's messages with the Storyteller (Trevor, 2026-10-27:
 * "Unilateral messaging to storyteller"; 2026-12-17, picked "Yes, as a two-way chat" for online
 * play). The game says which way it goes (its `communication` part, storyteller-chat.ts):
 * one-way, a phone sends, the Storyteller reads, and nothing comes back, not even the phone's
 * own message ("Players cannot see message once sent. Don't want ppl to use info to confirm
 * things"); two-way, both write and each phone sees its own chat. The room keeps it for the
 * current game only; a new game starts with none.
 */
import { parsePlayersPhase, type PlayersPhase } from '#lib/core/rules/game-phase.ts';
import type { Reaction } from './room-chat.ts';
import type { RoomMember, RoomState } from './room.ts';

/**
 * A safety cap only, never shown (Trevor, 2026-10-28: "There is no need for character limit
 * on messages"): long enough for any message, short enough that one can't swell the room.
 */
export const MAX_MESSAGE_LENGTH = 2000;
/**
 * All of a game's messages together stay under this, so the room's saved state and its
 * update to the Storyteller stay well inside the Worker's limits (Durable Object values and
 * WebSocket messages); a message past it is dropped.
 */
export const MAX_ROOM_MESSAGE_CHARS = 200_000;
/** One player's chat with the Storyteller holds at most this many messages a game, both sides. */
export const MAX_MESSAGES_PER_MEMBER = 200;
/** A second message from one side of a chat sooner than this after its last is dropped. */
export const MESSAGE_GAP_MS = 1000;

/** One message in a player's chat with the Storyteller, as the room keeps it. */
export interface PlayerMessage {
	id: string;
	/** The player whose chat it is in, whichever of them wrote it. */
	memberId: string;
	/** The Storyteller wrote it, to `memberId` (two-way only). */
	fromStoryteller?: true;
	text: string;
	/** Milliseconds since the epoch, the room's clock. */
	at: number;
	/** When in the game it was sent, as phones are told (`PublicGameState.now`). */
	phase?: PlayersPhase;
	/** The Storyteller has opened it. */
	read?: true;
	/** The player asks the Storyteller for a word in private (Trevor, 2026-10-27: "add a checkmark to request a storyteller consult"). */
	consult?: true;
	/** The message it answers, by id, in the same chat. */
	replyTo?: string;
	/** Earlier versions, oldest first, each with when it was replaced. */
	history?: { text: string; at: number }[];
	/** Who reacted with each reaction: the player's member id, or `storyteller`. */
	reactions?: Partial<Record<Reaction, string[]>>;
}

/** A message's text, trimmed and cut to length; `null` when there is nothing to send. */
export function cleanMessage(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	// Control characters other than line breaks are dropped; runs of blank lines are shortened.
	// eslint-disable-next-line no-control-regex
	const text = raw.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n');
	const trimmed = text.trim().slice(0, MAX_MESSAGE_LENGTH).trim();
	return trimmed || null;
}

/**
 * A member's message to the Storyteller. Ignored when the member isn't in the room, the
 * Storyteller's app can't show it (`inbox`), it has no text and asks for no consult, or the
 * phone has sent too many or too fast. `id` is made by the room.
 */
export function sendMessage(
	room: RoomState,
	memberId: string,
	raw: unknown,
	at: number,
	id: string,
	consult?: unknown,
	replyTo?: unknown
): RoomState {
	if (
		!mayMessage(
			room,
			room.members.find((m) => m.memberId === memberId)
		)
	)
		return room;
	return addMessage(room, memberId, raw, at, id, { consult, replyTo });
}

/**
 * Adds a message to `memberId`'s chat with the Storyteller: the player's own, or with
 * `fromStoryteller` the Storyteller's. A reply only answers a message in the same chat, and one
 * the player can see (two-way).
 */
export function addMessage(
	room: RoomState,
	memberId: string,
	raw: unknown,
	at: number,
	id: string,
	about: { consult?: unknown; replyTo?: unknown; fromStoryteller?: boolean } = {}
): RoomState {
	const text = cleanMessage(raw) ?? '';
	const consult = about.consult === true && !about.fromStoryteller;
	if (!text && !consult) return room;
	const all = room.messages ?? [];
	const chat = all.filter((m) => m.memberId === memberId);
	if (chat.length >= MAX_MESSAGES_PER_MEMBER) return room;
	const used = all.reduce((sum, m) => sum + m.text.length, 0);
	if (used + text.length > MAX_ROOM_MESSAGE_CHARS) return room;
	const last = chat.findLast((m) => !!m.fromStoryteller === !!about.fromStoryteller);
	if (last && at - last.at < MESSAGE_GAP_MS) return room;
	const message: PlayerMessage = { id, memberId, text, at };
	if (about.fromStoryteller) message.fromStoryteller = true;
	if (consult) message.consult = true;
	const { replyTo } = about;
	if (typeof replyTo === 'string' && room.storytellerTwoWay && chat.some((m) => m.id === replyTo))
		message.replyTo = replyTo;
	const phase = parsePlayersPhase(room.public?.now);
	if (phase) message.phase = phase;
	return { ...room, messages: [...all, message] };
}

/**
 * The Storyteller opened these messages, or with `read` false marked them unread again
 * (Trevor, 2026-10-28: "mark as unread, and only marked as read when entered"). Unknown ids
 * are ignored.
 */
export function readMessages(room: RoomState, ids: unknown, read = true): RoomState {
	if (!Array.isArray(ids) || !room.messages) return room;
	const chosen = new Set(ids.filter((i): i is string => typeof i === 'string'));
	const change = (m: PlayerMessage) => chosen.has(m.id) && !!m.read !== read;
	if (!room.messages.some(change)) return room;
	return {
		...room,
		messages: room.messages.map((m) => {
			if (!change(m)) return m;
			if (read) return { ...m, read: true };
			const { read: _read, ...unread } = m;
			void _read;
			return unread;
		})
	};
}

/**
 * Whether the Storyteller's app shows messages, from its hello: phones offer to send one only
 * then, so a message never goes to an app that would drop it unread.
 */
export function setInbox(room: RoomState, on: unknown): RoomState {
	if (on === true) return room.inbox ? room : { ...room, inbox: true };
	if (!room.inbox) return room;
	const { inbox: _off, ...rest } = room;
	void _off;
	return rest;
}

/**
 * Whether this member may message the Storyteller: the Storyteller's app shows messages, and
 * the member has a seat, or is a spectator (no seat) while the Storyteller lets spectators
 * message (Trevor, 2026-11-03: "allow storyteller to enable or disable spectators from
 * messaging the storyteller").
 */
export function mayMessage(room: RoomState, member: RoomMember | undefined): boolean {
	if (!room.inbox || !member) return false;
	return member.seatId !== undefined || !room.spectatorsMuted;
}

/**
 * Lets spectators message the Storyteller, or stops them. On until the Storyteller turns it
 * off, as before the setting; it stays as set from game to game in the room.
 */
export function setSpectatorMessages(room: RoomState, allow: unknown): RoomState {
	if (allow === false) return room.spectatorsMuted ? room : { ...room, spectatorsMuted: true };
	if (allow !== true || !room.spectatorsMuted) return room;
	const { spectatorsMuted: _muted, ...rest } = room;
	void _muted;
	return rest;
}

/** A new game: the last game's messages go with it. */
export function withoutMessages(room: RoomState): RoomState {
	if (!room.messages) return room;
	const { messages: _messages, ...rest } = room;
	void _messages;
	return rest;
}
