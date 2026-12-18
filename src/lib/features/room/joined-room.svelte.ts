import type { RoomPlayer } from './player.svelte.ts';
import { releaseRoom, useRoom } from './room-connection.ts';

/**
 * The room this phone is in while a player screen shows it, for the Your name row in
 * Settings > Player (Trevor, 2026-10-27: one Settings everywhere, the player cog opens it).
 * Settings opened anywhere else has no room, so no name to change.
 */
let current = $state.raw<RoomPlayer>();

export const joinedRoom = {
	get player(): RoomPlayer | undefined {
		return current;
	},
	/** Shows this room's name row in Settings; the returned function takes it away. */
	set(next: RoomPlayer): () => void {
		current = next;
		return () => {
			if (current === next) current = undefined;
		};
	}
};

/**
 * Holds room `room()` open and makes it the joined room while the calling component shows (the
 * player screen's cog, its game screen): set up in a component's script.
 */
export function holdJoinedRoom(room: () => string | undefined): {
	readonly player: RoomPlayer | undefined;
} {
	let player = $state.raw<RoomPlayer>();
	$effect(() => {
		const code = room();
		if (!code) return;
		const held = useRoom(code);
		player = held;
		const clear = joinedRoom.set(held);
		return () => {
			clear();
			releaseRoom(held);
			player = undefined;
		};
	});
	return {
		get player() {
			return player;
		}
	};
}
