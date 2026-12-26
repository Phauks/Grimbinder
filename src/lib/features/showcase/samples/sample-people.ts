/**
 * The made-up people of the Features page's frame (Trevor's pick, 2026-12-23: sample friends,
 * messages and a call): the account signed in there, and those it knows. They go by the demo
 * game's names, so the friends, the chats and the table are the same people.
 */
import type { AccountUser, DeviceAccounts } from '#lib/core/protocol/account/account-protocol.ts';
import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
import type { ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** When the frame's app opened: every sample is that long before it. */
const opened = Date.now();
export const ago = (ms: number): number => opened - ms;

export const SAMPLE_USER: AccountUser = {
	id: 'sample-you',
	email: 'you@example.com',
	username: 'You',
	icon: null,
	hasPassword: true,
	adult: true,
	adultAt: ago(90 * DAY),
	createdAt: ago(90 * DAY)
};

/** The accounts signed in on the made-up device: the one in use, and one waiting beside it. */
export const SAMPLE_ACCOUNTS: DeviceAccounts = {
	accounts: [
		{
			id: SAMPLE_USER.id,
			email: SAMPLE_USER.email,
			username: SAMPLE_USER.username,
			icon: SAMPLE_USER.icon,
			inUse: true,
			admin: false,
			pro: false
		},
		{
			id: 'sample-club',
			email: 'club@example.com',
			username: 'Friday table',
			icon: null,
			inUse: false,
			admin: false,
			pro: false
		}
	]
};

/** A made-up account's id, from its name. */
export const idOf = (name: string): string => `sample-${name.toLowerCase()}`;

/** The other way round. */
export const nameOf = (id: string): string =>
	id.replace(/^sample-(.)/, (_, first: string) => first.toUpperCase());

export const person = (name: string): ChatPerson => ({
	id: idOf(name),
	username: name,
	icon: null
});

/** `since`: how long ago the friendship, request or game was. */
export const friend = (name: string, since: number): FriendAccount => ({
	...person(name),
	at: ago(since)
});

export const you: ChatPerson = {
	id: SAMPLE_USER.id,
	username: SAMPLE_USER.username,
	icon: SAMPLE_USER.icon
};
