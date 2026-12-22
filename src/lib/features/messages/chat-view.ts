/** An account's chat as the shared chat screens show one (voice/chat/conversations.ts). */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import type { Conversation } from '#lib/features/voice/chat/conversations.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { AccountChat, ChatPerson } from './messages-protocol.ts';

export const nameOf = (person: Pick<ChatPerson, 'username'>): string =>
	person.username ?? t('friends.noUsername');

/** Its name: its own, or the people in it. */
export function chatTitle(chat: AccountChat): string {
	return chat.name || intl.list(chat.people.map(nameOf)) || t('messages.title');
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

/** `lines` are the open chat's; the list needs only the last. */
export function conversationOf(
	chat: AccountChat,
	me: string | undefined,
	lines?: readonly ChatLine[]
): Conversation {
	const shown = lines ?? (chat.last ? [chat.last] : []);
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
		...(chat.kind === 'group' ? {} : { profiles: chat.people.map((person) => person.icon) }),
		...(chat.closed ? { closed: t(`messages.closed.${chat.closed}`) } : {})
	};
}
