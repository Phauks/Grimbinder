/** What NamePanel asks a name for: a chat with several people, or a group's channel or heading. */
import { t } from '#lib/i18n/locale.svelte.ts';
import {
	MAX_CHANNEL_NAME,
	MAX_CHAT_NAME,
	type AccountChat,
	type ChatChannel,
	type ChatHeading
} from '#lib/core/protocol/messages/messages-protocol.ts';
import { channelName, headingName } from './chat-view.ts';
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

/** Names a chat with several people. */
export function chatNaming(chat: AccountChat): Naming {
	return {
		title: t('messages.name'),
		label: t('messages.name'),
		name: chat.name,
		most: MAX_CHAT_NAME,
		optional: true,
		save: (name) => messages.name(chat.id, name)
	};
}

/** Names a group's `heading`, or a new one. */
export function headingNaming(chat: AccountChat, heading: ChatHeading | undefined): Naming {
	const label = t('messages.heading.name');
	if (!heading) {
		return {
			title: t('messages.heading.add'),
			label,
			name: '',
			most: MAX_CHANNEL_NAME,
			adds: true,
			save: (name) => messages.addHeading(chat.id, name)
		};
	}
	return {
		title: t('messages.channel.rename', { name: headingName(heading) }),
		label,
		name: heading.name,
		most: MAX_CHANNEL_NAME,
		save: (name) => messages.renameHeading(chat.id, heading.id, name)
	};
}

/** Names a group's `channel`, or a new one, to write in or to talk in. */
export function channelNaming(
	chat: AccountChat,
	channel: ChatChannel | undefined,
	voice = false
): Naming {
	const label = t('messages.channel.name');
	if (!channel) {
		return {
			title: t(voice ? 'messages.channel.addVoice' : 'messages.channel.add'),
			label,
			name: '',
			most: MAX_CHANNEL_NAME,
			adds: true,
			save: (name) => messages.addChannel(chat.id, name, voice)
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
