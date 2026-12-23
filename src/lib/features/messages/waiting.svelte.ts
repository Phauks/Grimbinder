/** The menu's count of chats waiting to be read. */
import { signedInStore } from '#lib/features/account/signed-in-store.svelte.ts';

const messages = signedInStore(() => import('./messages.svelte.ts').then((m) => m.messages));

export const messagesWaiting = {
	/** 0 while signed out and until the chats are in. */
	get count(): number {
		return messages.current?.waiting ?? 0;
	}
};
