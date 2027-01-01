import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';

/**
 * Tells the Storyteller this player has what they were given in front of them (plan M161), once
 * for each: only while the app is on screen, so a phone in a pocket hasn't seen it. Call from
 * the setup of what draws it. Someone following the player tells nothing.
 */
export function tellSeen(player: () => RoomPlayer | undefined): void {
	const id = $derived(player()?.view?.nightInfo?.id);
	$effect(() => {
		const item = id;
		const room = player();
		if (!item || !room || room.view?.following) return;
		let told = false;
		const tell = () => {
			if (!told && document.visibilityState === 'visible')
				told = room.send({ type: 'night-seen', id: item });
		};
		tell();
		document.addEventListener('visibilitychange', tell);
		return () => document.removeEventListener('visibilitychange', tell);
	});
}
