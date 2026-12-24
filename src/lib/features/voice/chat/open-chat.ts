import { getContext, setContext } from 'svelte';
import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';

const KEY = Symbol('open-chat');

/** Says how this screen opens its own chat view on one chat; call from its setup. */
export function provideOpenChat(open: (id: string) => void): void {
	setContext(KEY, open);
}

/** Opens a chat, by id, in the screen this component is in: the Storyteller's pane by default. */
export function openChatOf(): (id: string) => void {
	return (
		getContext<((id: string) => void) | undefined>(KEY) ?? ((id) => playersDialog.showChat(id))
	);
}
