/**
 * What a room tells this device while it is locked or the app is closed, with no account: Back
 * to town (plan U12), and news of a slow game (plan M198). The device's push subscription is
 * shared with game invites (plan F8, `features/push/`); each of these is one use of it. The room
 * this device is in is given the address (RoomPlayer, `slow-news-link.ts`), and the service
 * worker shows the notification.
 */
import type { PushAddress } from '#lib/core/sync/web-push.ts';
import { devicePush, type PushBlocked } from '#lib/features/push/device-push.svelte.ts';
import type { PushUse } from '#lib/features/push/push-uses.ts';

export type { PushBlocked };

export class RoomPush {
	readonly #use: PushUse;
	// Never read by a screen, so it isn't reactive.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #listeners = new Set<(address: PushAddress | undefined) => void>();
	#told: PushAddress | undefined;

	constructor(use: PushUse) {
		this.#use = use;
		devicePush.listen(() => {
			const address = this.address;
			if (address?.endpoint === this.#told?.endpoint) return;
			this.#told = address;
			for (const listener of this.#listeners) listener(address);
		});
	}

	/** This phone's push address while alerts are on. */
	get address(): PushAddress | undefined {
		return devicePush.has(this.#use) ? devicePush.address : undefined;
	}

	get blocked(): PushBlocked | undefined {
		return devicePush.blocked;
	}

	get on(): boolean {
		return !this.blocked && devicePush.granted && !!this.address;
	}

	/** Called with the new address (or none) whenever alerts are turned on or off. */
	listen(listener: (address: PushAddress | undefined) => void): () => void {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}

	/** Asks the browser, so call it from a tap (iOS allows the prompt only then). */
	async turnOn(): Promise<boolean> {
		return !!(await devicePush.claim(this.#use));
	}

	/** The room this phone is in forgets the address (listen); others at their next call. */
	async turnOff(): Promise<void> {
		await devicePush.release(this.#use);
	}
}

export const callTownPush = new RoomPush('call-town');
export const slowGamePush = new RoomPush('slow-games');
