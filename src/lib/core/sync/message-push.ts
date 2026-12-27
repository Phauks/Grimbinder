/**
 * New messages on a phone with the app closed (Trevor picked the mockup's "Notify me of new
 * messages", 2026-12-22): per account and chat, off until turned on. A push names who wrote and
 * the chat, never what they wrote, since a locked phone shows it to anyone who looks.
 */

import { groupOfChat } from '#lib/core/protocol/messages/messages-protocol.ts';

/** A chat tells someone again after this long even if they haven't opened it since. */
export const MESSAGE_PUSH_AGAIN_MS = 60 * 60 * 1000;

/** A phone that is off this long finds the chat unread in the app instead. */
export const MESSAGE_PUSH_TTL_SECONDS = 24 * 60 * 60;

export interface MessagePushMessage {
	type: 'account-message';
	/** Who wrote; null when their account has no username. */
	from: string | null;
	/** The chat's name; empty when it has none. */
	name: string;
	/** The channel's name, in a group's chat with several, when it has one. */
	channel?: string;
	/** The chat's id, or its channel's: what a tap opens. */
	chat: string;
}

const CHAT_ID = /^[a-zA-Z0-9.-]{1,80}$/;

/**
 * The page a chat is on: a group's own for its channels, else Messages. The chat's id goes in the
 * hash, which never reaches the server.
 */
export function chatPath(chat: string): string {
	const group = groupOfChat(chat);
	return `${group === undefined ? '/messages' : `/groups/${group}`}#${chat}`;
}

/** The chat an address's hash names; undefined when it names none. */
export function chatInHash(hash: string): string | undefined {
	const id = hash.replace(/^#/, '');
	return CHAT_ID.test(id) ? id : undefined;
}

/** Whether a notification's path is a chat. */
export function isChatPath(path: unknown): path is string {
	if (typeof path !== 'string') return false;
	const chat = chatInHash(path.slice(path.indexOf('#')));
	return chat !== undefined && path === chatPath(chat);
}

/** The notification's words, from English templates (the service worker can't read the app's language). */
export function messageNotification(
	message: MessagePushMessage,
	words: { title: string; body: string; channel: string; someone: string }
): { title: string; body: string } {
	// One pass each, so a name that holds "{name}" or "$&" is shown as it is.
	const fill = (text: string, values: Record<string, string>) =>
		text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
	const { name, channel } = message;
	return {
		title: channel ? fill(words.channel, { group: name, name: channel }) : name || words.title,
		body: fill(words.body, { name: message.from || words.someone })
	};
}
