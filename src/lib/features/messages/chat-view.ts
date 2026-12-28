/** An account's chat as the shared chat screens show one (voice/chat/conversations.ts). */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import type { Conversation } from '#lib/features/voice/chat/conversations.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import {
	threadName,
	threadRoot,
	type AccountChat,
	type ChatChannel,
	type ChatHeading,
	type ChatPerson,
	type OpenedChat
} from '#lib/core/protocol/messages/messages-protocol.ts';

export const nameOf = (person: Pick<ChatPerson, 'username'>): string =>
	person.username ?? t('friends.noUsername');

/** Its name: its own, or the people in it. */
export function chatTitle(chat: AccountChat): string {
	return chat.name || intl.list(chat.people.map(nameOf)) || t('messages.title');
}

/** A channel's name; the first has one of ours until its owner names it. */
export function channelName(chat: AccountChat, channel: ChatChannel): string {
	if (channel.name) return channel.name;
	return t(channel.id === chat.id ? 'messages.channel.first' : 'messages.channel.unnamed');
}

/** A heading's name; one that an admin took down has none. */
export const headingName = (heading: Pick<ChatHeading, 'name'>): string =>
	heading.name || t('messages.channel.unnamed');

function subtitle(chat: AccountChat): string {
	if (chat.askedBy) return t('messages.askedYou', { name: nameOf(chat.askedBy) });
	if (chat.kind === 'group' && chat.notJoined) return t('messages.groupNotJoined');
	if (chat.kind === 'group') return t('messages.group', { count: chat.members });
	if (chat.kind === 'pair') return t('messages.pair');
	const waiting = new Set(chat.waiting);
	const here = chat.people.filter((person) => !waiting.has(person.id));
	return here.length
		? t('messages.several', { names: here.map(nameOf).join(', ') })
		: t('messages.waiting');
}

/** A chat as the list shows it; `lines` are the open chat's, the list needs only the last. */
export function conversationOf(
	chat: AccountChat,
	me: string | undefined,
	lines?: readonly ChatLine[]
): Conversation {
	const shown = lines ?? (chat.last ? [chat.last] : []);
	const writers = shown.filter((line) => !line.event && line.from !== me).map((line) => line.from);
	return {
		id: chat.id,
		kind: chat.kind === 'pair' ? 'private' : 'room',
		title: chatTitle(chat),
		subtitle: subtitle(chat),
		lines: shown,
		canSend: !chat.closed && !chat.notJoined,
		unread: chat.askedBy ? 1 : chat.unread,
		people: chat.kind === 'group' ? [...new Set(writers)] : chat.people.map((person) => person.id),
		// A group keeps the group symbol, as its page has.
		...(chat.kind === 'group' ? {} : { profiles: chat.people }),
		...(chat.closed ? { closed: t(`messages.closed.${chat.closed}`) } : {})
	};
}

/** A thread's name: its message's words, or ours when that is gone or hidden. */
export const threadTitle = (thread?: Pick<ChatChannel, 'name'>): string =>
	thread?.name || t('messages.thread');

/** An open thread: the message it is on, then what was written in it. */
function openThread(
	chat: AccountChat,
	id: string,
	me: string | undefined,
	opened: Pick<OpenedChat, 'lines' | 'pins' | 'more' | 'root' | 'on'>
): Conversation {
	const { root } = opened;
	const lines = root && !opened.more ? [root, ...opened.lines] : opened.lines;
	const listed = chat.threads?.find((thread) => thread.id === id);
	const on = chat.channels?.find((channel) => channel.id === (listed?.on ?? opened.on));
	return {
		...conversationOf(chat, me, lines),
		id,
		title: threadTitle(listed ?? (root && { name: threadName(root.text) })),
		subtitle: on ? t('messages.thread.in', { name: channelName(chat, on) }) : t('messages.thread'),
		pins: opened.pins,
		unread: listed?.unread ?? 0
	};
}

/** The open chat, or the channel `id` of it, as the chat beside the list shows it. */
export function openConversation(
	chat: AccountChat,
	id: string,
	me: string | undefined,
	opened: Pick<OpenedChat, 'lines' | 'pins' | 'more' | 'root' | 'on'> = {
		lines: [],
		pins: [],
		more: false
	}
): Conversation {
	if (threadRoot(id) !== undefined) return openThread(chat, id, me, opened);
	const whole = { ...conversationOf(chat, me, opened.lines), pins: opened.pins };
	const channel = chat.channels?.find((other) => other.id === id);
	if (!channel || chat.notJoined) return whole;
	return {
		...whole,
		id,
		title: t('messages.channel.title', { name: channelName(chat, channel) }),
		subtitle: t('messages.channel.of', { name: chat.name, count: chat.members }),
		unread: channel.unread
	};
}
