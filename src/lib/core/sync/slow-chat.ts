/**
 * How much of its chat a room keeps, and for how long. A game played in an evening keeps Town's
 * until it ends, for people whose connection was lost. A slow game (plan M198) is read hours or
 * days apart, so it keeps private messages too, until a week after it ends (Trevor, 2026-12-25:
 * "Yes, keep private chat"). The lines themselves are the room server's (worker/room-kept-chat.ts);
 * the Storyteller chat is part of the room (room-messages.ts), so what time does to it is here.
 */
import type { RoomState } from './room.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A slow game's chat goes this long after the game is over. */
export const CHAT_AFTER_MS = 7 * DAY_MS;
/** No message is kept for longer than this, however long its game lasts. */
export const CHAT_MAX_MS = 90 * DAY_MS;

export interface ChatKept {
	/** The most lines of Town's; the oldest goes first. */
	town: number;
	/** The most between each two players; none are kept when it is 0. */
	pair: number;
}
const EVENING: ChatKept = { town: 200, pair: 0 };
const SLOW: ChatKept = { town: 2000, pair: 500 };

/** When a slow game ended, by the room's clock. */
export interface SlowOver {
	at: number;
	/** Its chat has gone since. */
	chatGone?: true;
}

const isOver = (room: RoomState) => !!room.ended && room.ended.gameId === room.gameId;

/** What the room keeps of its chat now; undefined when nothing. */
export function chatKept(room: RoomState): ChatKept | undefined {
	if (!room.public?.slow) return room.ended ? undefined : EVENING;
	return isOver(room) && room.over?.chatGone ? undefined : SLOW;
}

/** Whether the room keeps private messages, and so everyone may delete their own. */
export const keepsPrivateChat = (room: RoomState): boolean => !!chatKept(room)?.pair;

/** Notes when a slow game ended; one that goes on after all has no end any more. */
export function noteSlowOver(room: RoomState, now: number): RoomState {
	const over = !!room.public?.slow && isOver(room);
	if (over === !!room.over) return room;
	if (over) return { ...room, over: { at: now } };
	const { over: _was, ...rest } = room;
	void _was;
	return rest;
}

/** When the room next has some of the Storyteller chat, or all its chat, to let go of. */
export function nextChatMoment(room: RoomState): number | undefined {
	if (!room.public?.slow) return undefined;
	const moments = (room.messages ?? []).map((m) => m.at + CHAT_MAX_MS);
	if (isOver(room) && room.over && !room.over.chatGone) moments.push(room.over.at + CHAT_AFTER_MS);
	return moments.length ? Math.min(...moments) : undefined;
}

/** What the time alone took from a slow game's Storyteller chat, and whether the rest goes too. */
export function passChatMoment(room: RoomState, now: number): RoomState {
	const at = nextChatMoment(room);
	if (at === undefined || now < at) return room;
	const { messages, ...rest } = room;
	if (isOver(room) && room.over && now >= room.over.at + CHAT_AFTER_MS)
		return { ...rest, over: { ...room.over, chatGone: true } };
	const kept = messages?.filter((m) => now < m.at + CHAT_MAX_MS) ?? [];
	return kept.length ? { ...rest, messages: kept } : rest;
}
