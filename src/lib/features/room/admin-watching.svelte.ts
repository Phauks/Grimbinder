/**
 * The rooms this device is in that an admin is watching now (Trevor, 2026-12-22): the board's
 * corner says so while they do. Kept by each room's socket (room-socket.svelte.ts).
 */
import { SvelteMap } from 'svelte/reactivity';

/** By socket, because a device can have two in one room (its seat and its call). */
const watched = new SvelteMap<object, string>();

export function setAdminWatching(socket: object, code: string, on: boolean): void {
	if (on) watched.set(socket, code);
	else watched.delete(socket);
}

export const adminWatches = (code: string | undefined): boolean =>
	code !== undefined && [...watched.values()].includes(code);
