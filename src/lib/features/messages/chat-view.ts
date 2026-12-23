/** An account's chat as the shared chat screens show one (voice/chat/conversations.ts). */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import type { ChatSwitcher } from '#lib/features/voice/chat/ChatHead.svelte';
import type { Conversation } from '#lib/features/voice/chat/conversations.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { AccountChat, ChatChannel, ChatPerson, OpenedChat } from './messages-protocol.ts';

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

/** Its channels when it has several and you are in it: one alone is just the chat. */
function channelsOf(chat: AccountChat): ChatChannel[] | undefined {
	return !chat.notJoined && (chat.channels?.length ?? 0) > 1 ? chat.channels : undefined;
}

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
	const channels = channelsOf(chat);
	const writers = shown.map((line) => line.from).filter((id) => id !== me);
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
		...(chat.closed ? { closed: t(`messages.closed.${chat.closed}`) } : {}),
		...(channels
			? {
					opens: chat.lastIn,
					channels: channels.map((channel) => ({
						id: channel.id,
						name: channelName(chat, channel),
						unread: channel.unread,
						muted: !!channel.muted
					}))
				}
			: {})
	};
}

/** The open chat, or the channel `id` of it, as the chat beside the list shows it. */
export function openConversation(
	chat: AccountChat,
	id: string,
	me: string | undefined,
	opened: Pick<OpenedChat, 'lines' | 'pins'> = { lines: [], pins: [] }
): Conversation {
	const whole = { ...conversationOf(chat, me, opened.lines), pins: opened.pins };
	const channel = whole.channels?.find((other) => other.id === id);
	if (!channel) return whole;
	return {
		...whole,
		id,
		title: t('messages.channel.title', { name: channel.name }),
		subtitle: t('messages.channel.of', { name: chat.name, count: chat.members }),
		unread: channel.unread
	};
}

/** Every chat and channel by itself: what a phone's open chat can switch to. */
export function switchable(list: readonly Conversation[]): ChatSwitcher['chats'] {
	return list.flatMap(({ id, title, unread, channels }) =>
		channels
			? channels.map((channel) => ({
					id: channel.id,
					title: t('messages.channel.inGroup', { group: title, name: channel.name }),
					unread: channel.unread
				}))
			: [{ id, title, unread }]
	);
}
