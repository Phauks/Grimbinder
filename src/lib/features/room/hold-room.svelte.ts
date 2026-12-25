import { joinedRoom } from './joined-room.svelte.ts';
import type { RoomPlayer } from './player.svelte.ts';
import { releaseRoom, useRoom } from './room-connection.ts';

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
