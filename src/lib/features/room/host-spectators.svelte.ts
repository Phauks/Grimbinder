import type { ClientMessage, HostView } from '#lib/core/sync/room.ts';

/**
 * Whether the Storyteller's room lets spectators join (core/sync/room-spectators.ts, Trevor
 * 2026-12-23). Chosen on New game's Visibility card and in Game settings; a choice made before
 * the room is open is sent once it is, and again whenever the room is back.
 */
export class HostSpectators {
	/** Spectators may join; true until the Storyteller turns it off. */
	allowed = $state(true);
	#send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	/** Lets spectators join, or keeps new ones out; kept for the room when it is offline. */
	set(allow: boolean): void {
		this.allowed = allow;
		this.#send({ type: 'spectators', allow });
	}

	receive(view: HostView): void {
		this.allowed = !view.noSpectators;
	}

	/** Tells a room that is back, or new, when spectators are kept out. */
	resend(): void {
		if (!this.allowed) this.#send({ type: 'spectators', allow: false });
	}

	clear(): void {
		this.allowed = true;
	}
}
