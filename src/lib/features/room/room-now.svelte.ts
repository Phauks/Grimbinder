/**
 * The Room this device is in while another page is open (Trevor, 2027-01-02, picked "A: Keep the
 * sidebar beside the Room"): looking something up no longer leaves the room or ends its call.
 * Next to nothing, as every page has it: the Room's screen says which room, and brings what goes
 * on outside it (lobby/RoomHere) and its bar (lobby/RoomBar) with its own code.
 *
 * It ends when they leave the room, a game's screen opens, or they join a voice channel.
 */
import type { Component } from 'svelte';
import { resolve } from '$app/paths';
import type { OwnRoom } from './own-room.svelte.ts';
import { roomHref } from './party-route.ts';

/** What the Room's screen brings for the other pages. */
export interface RoomParts {
	Here: Component<{ code: string }>;
	Bar: Component<{ room: OwnRoom; foot?: boolean }>;
}

class RoomNow {
	code = $state.raw<string>();
	parts = $state.raw<RoomParts>();
	/** This device runs that room, so the Room opens it without its code. */
	hosting = $state(false);
	/** The room, held while a page other than the Room is open. */
	room = $state.raw<OwnRoom>();
	/** Its bar is on that page: not for a room someone opened and is alone in, with no call. */
	shown = $state(false);

	/** Back to the Room. */
	get href(): string {
		return this.code && !this.hosting ? roomHref(this.code) : resolve('/room');
	}

	stay(code: string, hosting: boolean, parts: RoomParts): void {
		this.code = code;
		this.hosting = hosting;
		this.parts = parts;
	}

	/** Out of the room, or only of `code` when it is given. */
	end(code?: string): void {
		if (code && code !== this.code) return;
		this.code = undefined;
		this.shown = false;
	}
}

export const roomNow = new RoomNow();
