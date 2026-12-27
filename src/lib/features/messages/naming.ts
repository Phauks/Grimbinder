/** What NamePanel asks a name for: a chat with several people, or a channel of a group's chat. */
import { t } from '#lib/i18n/locale.svelte.ts';
import {
	MAX_CHANNEL_NAME,
	MAX_CHAT_NAME,
	type AccountChat,
	type ChatChannel
} from '#lib/core/protocol/messages/messages-protocol.ts';
import { channelName } from './chat-view.ts';
import { messages } from './messages.svelte.ts';

export interface Naming {
	title: string;
	label: string;
	/** Its name now. */
	name: string;
	most: number;
	/** It may go without a name. */
	optional?: true;
	/** Naming it adds it. */
	adds?: true;
	save: (name: string) => Promise<void>;
}

/** Names a chat with several people, a group's `channel`, or a new channel of it. */
export function namingOf(chat: AccountChat, channel: ChatChannel | undefined): Naming {
	if (chat.kind !== 'group') {
		return {
			title: t('messages.name'),
			label: t('messages.name'),
			name: chat.name,
			most: MAX_CHAT_NAME,
			optional: true,
			save: (name) => messages.name(chat.id, name)
		};
	}
	const label = t('messages.channel.name');
	if (!channel) {
		return {
			title: t('messages.channel.add'),
			label,
			name: '',
			most: MAX_CHANNEL_NAME,
			adds: true,
			save: (name) => messages.addChannel(chat.id, name)
		};
	}
	return {
		title: t('messages.channel.rename', { name: channelName(chat, channel) }),
		label,
		name: channel.name,
		most: MAX_CHANNEL_NAME,
		save: (name) => messages.renameChannel(channel.id, name)
	};
}
