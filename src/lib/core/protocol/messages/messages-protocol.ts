/**
 * Messages between accounts, outside any game (Trevor, 2026-12-22: "improve messaging
 * functionality between accounts outside of games. Allow multi user conversations"): what the
 * app and the Worker (`worker/messages/`) send each other. He picked a page of its own, with
 * friends' chats and a chat for each group.
 *
 *   GET  /api/messages            -> 200 MessagesResponse
 *   POST /api/messages/<action>   one of MESSAGE_ACTIONS, its body below
 *   GET  /api/messages/live       a WebSocket that sends LiveEvent
 *   POST /api/messages/voice-join, /voice-now, /voice-play and the socket /voice/<at>: voice channels
 *
 * Chat ids and words travel in bodies, never in an address.
 *
 * A message in a group's channel can have a thread (Trevor, 2026-12-27): `chat` is then the
 * thread's id (threadId), and opening it or writing in it needs no step before.
 */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import { isItemId } from '#lib/core/workshop/item-id.ts';

export const MESSAGES_API = '/api/messages';
export const MESSAGES_LIVE_API = `${MESSAGES_API}/live`;
/** `POST { chat }`: about to join this voice channel, or an item's call (itemCallId). -> VoiceJoined */
export const VOICE_JOIN_API = `${MESSAGES_API}/voice-join`;
/** `POST { chat }`: who is in each voice channel of a group's chat, or an item's call. -> ChannelsNow */
export const VOICE_NOW_API = `${MESSAGES_API}/voice-now`;
/** `POST { chat, room }`: the room you run has a game for the people in this voice channel. */
export const VOICE_PLAY_API = `${MESSAGES_API}/voice-play`;
/** A WebSocket to the channel `at` (VoiceJoined), with the messages of core/sync/voice-channel.ts. */
export const voiceSocketApi = (at: string) => `${MESSAGES_API}/voice/${at}`;

/** Where a voice channel's socket is: an id that names neither the group nor the channel. */
export interface VoiceJoined {
	at: string;
}

/** What an account may do, as `POST /api/messages/<action>`. */
export const MESSAGE_ACTIONS = [
	/**
	 * `{ ids, name?, from? }`: a chat with one friend, or a new one with several. With `from`, a chat
	 * with several people, everyone who joined that one is asked too. -> StartedChat
	 */
	'start',
	/** `{ chat, before? }`: its newest lines, or those before a line. -> OpenedChat */
	'open',
	/** `{ chat, text, replyTo? }`, or `{ chat, card }` with a NewCard (cards-protocol.ts). -> SentLine */
	'send',
	/** `{ chat, line }`: where a card leads. -> OpenedCard */
	'open-card',
	/** `{ chat, line, text }`: your own words; a card stays as it was sent. */
	'edit',
	/** `{ chat, line }`: your own line, for everyone; a group's owner, any line in its chat. */
	'delete',
	/** `{ chat, line, emoji, on }` */
	'react',
	/** `{ chat, line, on }`: pins a line for everyone in the chat, or unpins it. */
	'pin',
	/** `{ chat, stop? }`: you are typing in it now, or stopped; passed on, and never stored (chat-typing.ts). */
	'typing',
	/** `{ chat, at }`: read up to then. Nobody else is told. */
	'read',
	/** `{ chat, join }`: whether you join a chat a friend asked you into. */
	'answer',
	/**
	 * `{ chat, ids }`: asks more of your friends into a chat with several people, who then see its
	 * messages as far back as you do.
	 */
	'add',
	/** `{ chat, name }`: names a chat with several people, or takes its name away. */
	'name',
	/** `{ chat }`: leaves a chat with several people. */
	'leave',
	/** `{ chat, line }`: blocks who wrote a line, a friend or not. */
	'block',
	/** `{ chat, off }`: a group's owner turns its chat off, or on again, in every channel. */
	'switch',
	/** `{ chat, name, voice? }`: a group's owner adds a channel to its chat, or a voice channel. */
	'add-channel',
	/** `{ chat, name }`: its owner renames a channel. */
	'rename-channel',
	/** `{ chat }`: its owner deletes a channel, with its messages; never the first. */
	'delete-channel',
	/** `{ chat, name }`: a group's owner adds a heading to sort its channels under. */
	'add-heading',
	/** `{ chat, heading, name }`: its owner renames a heading. */
	'rename-heading',
	/** `{ chat, heading }`: its owner deletes a heading; the channels under it stay, with none. */
	'delete-heading',
	/** `{ chat, layout }`: its owner puts channels and headings in order (group-layout.ts). */
	'arrange',
	/** `{ chat, on }`: whether a channel is left out of what you haven't read. Nobody else is told. */
	'mute',
	/** `{ chat, on }`: whether you are notified of new lines in it with the app closed. */
	'notify',
	/** `{ chat }`: you know that your yes to a group's chat covers its channels (`tellOfChannels`). */
	'know-channels'
] as const;
export type MessageAction = (typeof MESSAGE_ACTIONS)[number];

export function isMessageAction(value: string): value is MessageAction {
	return (MESSAGE_ACTIONS as readonly string[]).includes(value);
}

export function messageActionApi(action: MessageAction): string {
	return `${MESSAGES_API}/${action}`;
}

/** People in one chat with several friends, you included. A group's chat holds its members. */
export const MAX_CHAT_PEOPLE = 20;
/** Chats with several people one account may be in when it starts or joins another. */
export const MAX_CHATS = 100;
export const MAX_CHAT_NAME = 60;
/** Channels to write in, in one group's chat, the first included. */
export const MAX_CHANNELS = 20;
/** Voice channels in one group. */
export const MAX_VOICE_CHANNELS = 10;
export const MAX_CHANNEL_NAME = 40;
/** Threads listed under a group's channels: the newest, for this long after their last message. */
export const MAX_LISTED_THREADS = 20;
export const THREAD_LISTED_MS = 7 * 24 * 60 * 60 * 1000;
/** Headings a group's channels are sorted under. */
export const MAX_HEADINGS = 10;
/** Lines pinned at once in one chat, or one channel of a group's. */
export const MAX_PINS = 50;
/** Lines sent at a time, the newest first asked for. */
export const LINES_PER_PAGE = 60;
/** A message is deleted this long after it was sent; the page and the privacy page say so. */
export const MESSAGE_TTL_MS = 365 * 24 * 60 * 60 * 1000;
/**
 * Nobody added to a chat sees a message sent before this: until then the privacy page said that
 * they wouldn't, and people wrote by that.
 */
export const HISTORY_FROM = Date.UTC(2026, 11, 28);
/** Chats one account may start a day with the people of another chat, who may not be friends. */
export const CHATS_FROM_CHAT_PER_DAY = 10;
/** `ChatLine.scope` of these lines; a game's own chats have others (room-chat.ts). */
export const ACCOUNT_SCOPE = 'account';

/** `pair`: two friends; `several`: friends who joined; `group`: a group's members. */
export type ChatKind = 'pair' | 'several' | 'group';

/** Someone in a chat, as the app shows them: never their email. */
export interface ChatPerson {
	id: string;
	/** Null when the account has no username. */
	username: string | null;
	icon: string | null;
}

/**
 * Why nobody can write in a chat now: its two people aren't friends (one who was blocked sees
 * just this), they are in the same room now, where the game's own rules on talking hold, or the
 * group's owner turned the chat off.
 */
export type ChatClosed = 'not-friends' | 'same-room' | 'off';

/**
 * One channel of a group's chat (Trevor, 2026-12-22: "Allow channels in the groups as well"; on
 * the group's own screen since 2026-12-27). Every member who said yes to the chat is in all of them.
 */
export interface ChatChannel {
	/** What its lines are opened and sent by, as a chat's id is. The first has the chat's own. */
	id: string;
	/** Empty for the first until its owner names it, and for one whose name an admin took down. */
	name: string;
	/** A voice channel: a call its members join, with nothing written in it. */
	voice?: true;
	/** Lines from others since you last read it; 0 while you mute it. */
	unread: number;
	muted?: true;
	/** The heading it is under; left out for none. */
	heading?: number;
	/** Set for a thread: the id of the channel its message is in. */
	on?: string;
}

/** A heading in a group, with channels under it (group-layout.ts). */
export interface ChatHeading {
	id: number;
	/** Empty when an admin took it down. */
	name: string;
}

/** One chat in the list. */
export interface AccountChat {
	id: string;
	kind: ChatKind;
	/** Its name; empty for a pair, and for several people who gave it none. */
	name: string;
	/** Everyone else in it. For a group, none: only its owner sees who its members are. */
	people: ChatPerson[];
	/** How many are in it, you included; for a group, how many joined its chat. */
	members: number;
	/** Those of `people` who were asked and haven't joined yet; never sent for a group. */
	waiting?: string[];
	/** You haven't said yes to it: nothing said in it is sent to you. */
	notJoined?: true;
	/** Who asked you into it, a friend or someone in `sharedChat`. A group's members may join its chat without that. */
	askedBy?: ChatPerson;
	/** While you are asked: you'll see messages from before. */
	history?: true;
	/** While you are asked: the id of a chat you share with who asked you. */
	sharedChat?: string;
	/** Its newest line, and who wrote it. */
	last?: ChatLine;
	lastFrom?: ChatPerson;
	/** The channel `last` was written in; for a chat without channels, its own id. */
	lastIn?: string;
	/** Lines from others since you last read it, in every channel you don't mute. */
	unread: number;
	/** A group's, as its owner put them in order, once you joined its chat, or for its owner. */
	channels?: ChatChannel[];
	/**
	 * Threads on messages in those channels (threadId), the newest first; older ones are opened from
	 * their message. Each is named by the message, empty when you can't see it.
	 */
	threads?: ChatChannel[];
	/** The headings they are under, in order; left out for none. */
	headings?: ChatHeading[];
	/** You said yes before the chat had channels, and haven't been told that it covers them. */
	tellOfChannels?: true;
	/** You are notified of its new lines with the app closed. */
	notify?: true;
	closed?: ChatClosed;
	/** You started the group, so you may delete any line and turn the chat off. */
	owner?: true;
}

export interface MessagesResponse {
	/** The newest first. */
	chats: AccountChat[];
}

export interface StartedChat extends MessagesResponse {
	chat: string;
}

export interface OpenedChat {
	/** Oldest first. */
	lines: ChatLine[];
	/** Everyone who wrote, reacted or is named in `lines`. */
	people: ChatPerson[];
	/** There are earlier lines. */
	more: boolean;
	/** Every pinned line of the chat, oldest first; none with an earlier page. */
	pins: ChatLine[];
	/** The message a thread is on; none with an earlier page, or when it was deleted. */
	root?: ChatLine;
	/** The id of the channel that `root` is in. */
	on?: string;
}

export interface SentLine {
	line: ChatLine;
}

/** What an open app is told as it happens. */
export type LiveEvent =
	/**
	 * A line that is new, edited, pinned or reacted to, as it is now, and who wrote it or reacted.
	 * `about`: the others an event names.
	 */
	| { type: 'line'; chat: string; line: ChatLine; by: ChatPerson; about?: ChatPerson[] }
	| { type: 'deleted'; chat: string; line: string }
	| { type: 'typing'; chat: string; by: ChatPerson; stop?: true }
	/** Someone came to a voice channel of this group's chat, or left one: ask who is in them. */
	| { type: 'voice'; chat: string }
	/** The chats or the people in them changed: ask for the list again. */
	| { type: 'list' }
	/** A question about a ruling, an answer or how it was ruled (features/rulings): ask again. */
	| { type: 'rulings' };

/** A group's chat, by the group's join code. */
export function groupChatId(code: string): string {
	return `g-${code}`;
}

/** The group's join code in the id of its chat or a channel of it; undefined for any other chat. */
export function groupOfChat(id: string): string | undefined {
	return id.startsWith('g-') ? id.slice(2).split('.')[0] : undefined;
}

/** The call of the people who work on a Workshop item, by the item's id: no chat goes with it. */
export function itemCallId(item: string): string {
	return `item-${item}`;
}

/** The item whose people's call `id` is; undefined for any other. */
export function itemOfCall(id: string): string | undefined {
	const item = id.startsWith('item-') ? id.slice(5) : undefined;
	return isItemId(item) ? item : undefined;
}

/**
 * A channel's id: its number after the group chat's; the first, 0, has the chat's own. A thread's
 * number is that of the message it is on, below zero.
 */
export function channelId(chat: string, channel: number): string {
	if (channel < 0) return `${chat}.t${-channel}`;
	return channel ? `${chat}.${channel}` : chat;
}

/** The chat an id is of, and which of its channels: 0 for the first, and for any other chat. */
export function chatAndChannel(id: string): { chat: string; channel: number } {
	const found = /^(g-[^.]+)\.(t?)([1-9]\d{0,14})$/.exec(id);
	if (!found) return { chat: id, channel: 0 };
	const number = Number(found[3]);
	return { chat: found[1], channel: found[2] ? -number : number };
}

/** The thread on a message in a group's chat, `chat` being the group's or any channel of it. */
export const threadId = (chat: string, line: string): string =>
	channelId(chatAndChannel(chat).chat, -Number(line));

/** The message that the thread `id` is on; undefined for anything but a thread. */
export function threadRoot(id: string): string | undefined {
	const { channel } = chatAndChannel(id);
	return channel < 0 ? String(-channel) : undefined;
}

/** What a thread is called: the message it is on, cut to length at a word. */
export function threadName(text: string): string {
	const words = text.trim().replace(/\s+/g, ' ');
	if (words.length <= MAX_CHANNEL_NAME) return words;
	const cut = words.slice(0, MAX_CHANNEL_NAME);
	return `${cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut}…`;
}

/** A chat's name as stored: one line, trimmed and cut to length; empty for none. */
export function normaliseChatName(value: unknown): string {
	if (typeof value !== 'string') return '';
	return value.trim().replace(/\s+/g, ' ').slice(0, MAX_CHAT_NAME);
}
