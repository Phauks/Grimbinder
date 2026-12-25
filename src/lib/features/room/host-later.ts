import type { RoomHost } from './host.svelte.ts';

/**
 * Runs `act` on this device's room once its code has loaded, for New game, which shows before it
 * needs the room. Calls run in the order they were made.
 */
export async function withRoomHost<T>(act: (host: RoomHost) => T): Promise<Awaited<T>> {
	const { roomHost } = await import('./host.svelte.ts');
	return await act(roomHost());
}
