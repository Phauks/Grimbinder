/**
 * The menu's count of chats waiting to be read. Every page has the menu, so the messages
 * themselves (`messages.svelte.ts`) load only once someone is signed in, which keeps them out of
 * what a page downloads before it opens (scripts/check-load-size.ts).
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';

type Messages = (typeof import('./messages.svelte.ts'))['messages'];

let messages = $state.raw<Messages>();

function start(): void {
	if (messages || !account.user) return;
	import('./messages.svelte.ts').then(
		(module) => (messages = module.messages),
		(e: unknown) => reportError(e, { area: 'friends', notify: false })
	);
}

account.onChange(start);
start();

export const messagesWaiting = {
	/** 0 while signed out and until the chats are in. */
	get count(): number {
		return messages?.waiting ?? 0;
	}
};
