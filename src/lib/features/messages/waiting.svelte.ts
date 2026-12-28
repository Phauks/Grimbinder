/** The menu's counts of chats, and of groups, with something to read. */
import { signedInStore } from '#lib/features/account/signed-in-store.svelte.ts';

const messages = signedInStore(() => import('./messages.svelte.ts').then((m) => m.messages));

export const messagesWaiting = {
	/** 0 while signed out and until the chats are in. */
	get count(): number {
		return messages.current?.waiting ?? 0;
	},
	get groups(): number {
		return messages.current?.groupsWaiting ?? 0;
	}
};
