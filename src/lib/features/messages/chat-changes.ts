/**
 * What a new message, an edit, a reaction or a deletion does to the chats an app holds
 * (messages.svelte.ts). The same line may arrive twice, as the answer to sending it and as it
 * is sent to every open app, so each change is safe to repeat.
 */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import {
	chatAndChannel,
	threadId,
	threadName,
	type AccountChat,
	type ChatChannel,
	type ChatPerson,
	type OpenedChat
} from '#lib/core/protocol/messages/messages-protocol.ts';

const order = (line: ChatLine) => Number(line.id);

/** The pinned lines with `line` as it is now: among them, or gone once it isn't pinned. */
function putPin(pins: readonly ChatLine[], line: ChatLine): ChatLine[] {
	const others = pins.filter((other) => other.id !== line.id);
	return line.pinned ? [...others, line].sort((a, b) => order(a) - order(b)) : others;
}

/** `opened` with `line` as it is now: in its place, or at the end when it is new. */
export function putLine(
	before: OpenedChat,
	line: ChatLine,
	by: ChatPerson,
	about: readonly ChatPerson[] = []
): OpenedChat {
	const people = about.reduce(withPerson, before.people);
	const opened = { ...before, people, pins: putPin(before.pins, line) };
	const { lines } = opened;
	const at = lines.findIndex((other) => other.id === line.id);
	const last = lines.at(-1);
	// Older than what is shown, and not in it: it comes with the earlier page it is on.
	if (at < 0 && last && order(line) < order(last)) {
		return { ...opened, people: withPerson(opened.people, by) };
	}
	return {
		...opened,
		lines: at < 0 ? [...lines, line] : lines.with(at, line),
		people: withPerson(opened.people, by)
	};
}

const withPerson = (people: ChatPerson[], by: ChatPerson): ChatPerson[] => [
	...people.filter((person) => person.id !== by.id),
	by
];

/** `opened` without line `id`, deleted. */
export function dropLine(opened: OpenedChat, id: string): OpenedChat {
	const left = (lines: ChatLine[]) => lines.filter((line) => line.id !== id);
	return { ...opened, lines: left(opened.lines), pins: left(opened.pins) };
}

/** What came for a chat while its lines were on their way. */
export type Came = { line: ChatLine; by: ChatPerson; about?: ChatPerson[] } | { deleted: string };

/** A page the server read, with what `came` before it got here: a line sent at once isn't in it. */
export const caughtUp = (page: OpenedChat, came: readonly Came[]): OpenedChat =>
	came.reduce(
		(now, one) =>
			'deleted' in one ? dropLine(now, one.deleted) : putLine(now, one.line, one.by, one.about),
		page
	);

/** `opened` with an earlier page in front. */
export function putEarlier(opened: OpenedChat, page: OpenedChat): OpenedChat {
	const here = new Set(opened.lines.map((line) => line.id));
	const known = new Set(opened.people.map((person) => person.id));
	return {
		...opened,
		lines: [...page.lines.filter((line) => !here.has(line.id)), ...opened.lines],
		people: [...opened.people, ...page.people.filter((person) => !known.has(person.id))],
		more: page.more
	};
}

/** `opened`, a thread, with the message it is on as it is now; without one once it is deleted. */
export function putRoot(
	opened: OpenedChat,
	root: ChatLine | undefined,
	by?: ChatPerson
): OpenedChat {
	const next = { ...opened, people: by ? withPerson(opened.people, by) : opened.people };
	if (root) next.root = root;
	else delete next.root;
	return next;
}

/** Everywhere a chat can be written in: its channels, and the threads on their messages. */
export const placesIn = (chat: AccountChat): ChatChannel[] => [
	...(chat.channels ?? []),
	...(chat.threads ?? [])
];

/** The thread on a message, when it is listed under the message's channel. */
const threadOn = (chat: AccountChat | undefined, id: string, line: string) =>
	chat?.threads?.find((thread) => thread.id === threadId(id, line));

/** Whether the list must be asked for again: a thread came to it, or something was deleted in one. */
export function threadsChanged(
	chats: readonly AccountChat[],
	id: string,
	deleted?: string
): boolean {
	const chat = chatOf(chats, id);
	if (deleted !== undefined && threadOn(chat, id, deleted)) return true;
	if (chatAndChannel(id).channel >= 0) return false;
	return deleted !== undefined || !chat?.threads?.some((thread) => thread.id === id);
}

/**
 * The chat an id is of, itself or one of its channels; undefined when it has no such channel.
 * A thread is always there to open: only the newest are listed.
 */
export function chatOf(chats: readonly AccountChat[], id: string): AccountChat | undefined {
	const { chat, channel } = chatAndChannel(id);
	const found = chats.find((other) => other.id === chat);
	return channel <= 0 || found?.channels?.some((other) => other.id === id) ? found : undefined;
}

/** `chat` with `count` more lines unread in the channel or chat `id`; none left with 0. */
function countUnread(chat: AccountChat, id: string, count: number): AccountChat {
	const add = (unread: number) => (count ? unread + count : 0);
	if (!chat.channels) return { ...chat, unread: add(chat.unread) };
	const counted = (places: ChatChannel[]) =>
		places.map((place) => (place.id === id ? { ...place, unread: add(place.unread) } : place));
	const next = {
		...chat,
		channels: counted(chat.channels),
		...(chat.threads ? { threads: counted(chat.threads) } : {})
	};
	return { ...next, unread: placesIn(next).reduce((sum, { unread }) => sum + unread, 0) };
}

/** The list once the chat or channel `id` is read. */
export function listRead(chats: readonly AccountChat[], id: string): AccountChat[] {
	const read = chatOf(chats, id);
	return chats.map((chat) => (chat === read ? countUnread(chat, id, 0) : chat));
}

/**
 * The list after `line` in `chat`: a new one is its last line, counted as unread unless it is
 * `me`'s or the chat is on the screen (`shown`), and brings the chat to the top. In a channel
 * this account mutes it does neither, and an event isn't a message. Lines count up through all channels of a chat.
 */
export function listLine(
	chats: readonly AccountChat[],
	id: string,
	line: ChatLine,
	by: ChatPerson,
	{ me, shown }: { me: string | undefined; shown: boolean }
): AccountChat[] {
	const held = chatOf(chats, id);
	if (!held || line.event || placesIn(held).find((place) => place.id === id)?.muted)
		return [...chats];
	// A thread is called what its message says, also once that is changed.
	const thread = threadOn(held, id, line.id);
	const chat = thread
		? {
				...held,
				threads: held.threads?.map((one) =>
					one === thread ? { ...one, name: threadName(line.text) } : one
				)
			}
		: held;
	if (thread) chats = chats.map((other) => (other === held ? chat : other));
	const newest = chat.last;
	if (newest && order(line) < order(newest)) return [...chats];
	const isNew = !newest || order(line) > order(newest);
	const counts = isNew && line.from !== me && !shown;
	const next: AccountChat = {
		...(counts ? countUnread(chat, id, 1) : chat),
		last: line,
		lastFrom: isNew ? by : chat.lastFrom,
		lastIn: id
	};
	if (!isNew) return chats.map((other) => (other === chat ? next : other));
	return [next, ...chats.filter((other) => other !== chat)];
}
