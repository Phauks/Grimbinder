/**
 * What a new message, an edit, a reaction or a deletion does to the chats an app holds
 * (messages.svelte.ts). The same line may arrive twice, as the answer to sending it and as it
 * is sent to every open app, so each change is safe to repeat.
 */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import type { AccountChat, ChatPerson, OpenedChat } from './messages-protocol.ts';

const order = (line: ChatLine) => Number(line.id);

/** `opened` with `line` as it is now: in its place, or at the end when it is new. */
export function putLine(opened: OpenedChat, line: ChatLine, by: ChatPerson): OpenedChat {
	const { lines } = opened;
	const at = lines.findIndex((other) => other.id === line.id);
	const last = lines.at(-1);
	// Older than what is shown, and not in it: it comes with the earlier page it is on.
	if (at < 0 && last && order(line) < order(last)) return opened;
	return {
		...opened,
		lines: at < 0 ? [...lines, line] : lines.with(at, line),
		people: [...opened.people.filter((person) => person.id !== by.id), by]
	};
}

/** `opened` with an earlier page in front. */
export function putEarlier(opened: OpenedChat, page: OpenedChat): OpenedChat {
	const here = new Set(opened.lines.map((line) => line.id));
	const known = new Set(opened.people.map((person) => person.id));
	return {
		lines: [...page.lines.filter((line) => !here.has(line.id)), ...opened.lines],
		people: [...opened.people, ...page.people.filter((person) => !known.has(person.id))],
		more: page.more
	};
}

/**
 * The list after `line` in `chat`: a new one is its last line, counted as unread unless it is
 * `me`'s or the chat is on the screen (`shown`), and brings the chat to the top.
 */
export function listLine(
	chats: readonly AccountChat[],
	id: string,
	line: ChatLine,
	by: ChatPerson,
	{ me, shown }: { me: string | undefined; shown: boolean }
): AccountChat[] {
	const chat = chats.find((other) => other.id === id);
	if (!chat) return [...chats];
	const newest = chat.last;
	if (newest && order(line) < order(newest)) return [...chats];
	const isNew = !newest || order(line) > order(newest);
	const next: AccountChat = {
		...chat,
		last: line,
		lastFrom: isNew ? by : chat.lastFrom,
		unread: chat.unread + (isNew && line.from !== me && !shown ? 1 : 0)
	};
	if (!isNew) return chats.map((other) => (other.id === id ? next : other));
	return [next, ...chats.filter((other) => other.id !== id)];
}
