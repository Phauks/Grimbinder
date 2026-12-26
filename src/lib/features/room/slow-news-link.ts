import type { ClientMessage } from '#lib/core/sync/room-protocol.ts';
import { slowGamePush } from './call-town-push.svelte.ts';

/**
 * Gives a slow game's room this device's push address while its notifications are on (plan M198),
 * for a player's device and the Storyteller's alike. Any other room is told nothing.
 */
export class SlowNewsLink {
	readonly #send: (message: ClientMessage) => boolean;
	/** The room on the line now has a slow game, and was told. */
	#slow = false;
	#stop: (() => void) | undefined;

	/** `showing`: also says when the app is on screen, for a device that doesn't already. */
	constructor(send: (message: ClientMessage) => boolean, showing = false) {
		this.#send = send;
		const visible = () => this.#slow && this.#sendShowing();
		if (showing) document.addEventListener('visibilitychange', visible);
		this.#showing = showing;
		const listening = slowGamePush.listen(() => this.#slow && this.#tell());
		this.#stop = () => {
			document.removeEventListener('visibilitychange', visible);
			listening();
		};
	}
	readonly #showing: boolean;

	/** The line opened, perhaps to another room: it is told again once it says its game is slow. */
	opened(): void {
		this.#slow = false;
	}

	/** What the room last said of its game. */
	saw(slow: boolean): void {
		if (slow === this.#slow) return;
		this.#slow = slow;
		if (!slow) return;
		if (slowGamePush.address) this.#tell();
		if (this.#showing) this.#sendShowing();
	}

	stop(): void {
		this.#stop?.();
		this.#stop = undefined;
		this.#slow = false;
	}

	#tell(): void {
		const { address } = slowGamePush;
		this.#send({ type: 'push', slow: true, ...(address ? { address } : {}) });
	}

	#sendShowing(): void {
		this.#send({ type: 'showing', on: document.visibilityState === 'visible' });
	}
}
