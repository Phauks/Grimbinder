import type { GameId } from '#lib/core/model/index.ts';
import { hostRoom } from './host-storage.ts';
import { roomHost } from './host.svelte.ts';
import { sayToRoom } from './say-to-room.ts';

/**
 * A slow game's room goes with the game (plan M198), as nobody could run it again; a room
 * that can't be reached now deletes itself after two quiet weeks.
 */
export function closeSlowRoom(gameId: GameId): void {
	if (hostRoom.slowGame === gameId) return roomHost().close();
	const room = hostRoom.forgetSlow(gameId);
	if (room) void sayToRoom(room.code, { role: 'host', key: room.key }, { type: 'close' });
}
