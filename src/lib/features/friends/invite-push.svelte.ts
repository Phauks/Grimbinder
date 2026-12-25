/**
 * "Notify me of game invites" on Friends (plan F8), a group's "Notify me of new games" (plan
 * M119), a chat's "Notify me of new messages" and Rulings' own switch (plan M159): this device's push address, kept on the
 * signed-in account, so what it asked for reaches the phone with the app closed. Off until turned
 * on, per account and device, and each kind on its own (Trevor: friends must not be spammy).
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { call } from '#lib/features/account/account-api.ts';
import { devicePush, type PushBlocked } from '#lib/features/push/device-push.svelte.ts';
import { ACCOUNT_USES } from '#lib/features/push/push-uses.ts';
import {
	FRIEND_PUSH_API,
	type InvitePushState,
	type PushKind
} from '#lib/core/protocol/friends/friends-protocol.ts';

export class AccountPush {
	/** Whether the signed-in account notifies this device of this kind. */
	on = $state(false);
	readonly #kind: PushKind;
	/** The endpoint the account was given, to swap when the device's address changes. */
	#endpoint: string | undefined;
	/** Bumped when the account changes, so an answer for the previous one is dropped. */
	#generation = 0;

	constructor(kind: PushKind) {
		this.#kind = kind;
		account.onChange(() => {
			this.#generation++;
			this.on = false;
			this.#endpoint = undefined;
			void this.refresh();
		});
		// Off, the device's subscription may only now have been read: ask again.
		devicePush.listen(() => void (this.on ? this.#follow() : this.refresh()));
	}

	get blocked(): PushBlocked | undefined {
		return devicePush.blocked;
	}

	/** Asks the account whether this device is on its list (Friends opening). */
	async refresh(): Promise<void> {
		const address = devicePush.address;
		const started = this.#generation;
		if (account.status !== 'signed-in' || !address || !devicePush.has(this.#kind)) {
			this.on = false;
			return;
		}
		try {
			const state = await call<InvitePushState>(FRIEND_PUSH_API, 'POST', {
				endpoint: address.endpoint,
				kind: this.#kind
			});
			if (started !== this.#generation) return;
			this.on = state.on;
			this.#endpoint = state.on ? address.endpoint : undefined;
		} catch {
			// Offline or an older Worker: shown as it was.
		}
	}

	/**
	 * Subscribes this device and gives the account its address. Asks the browser, so call it
	 * from a tap. False when the browser or the server refused.
	 */
	async turnOn(): Promise<boolean> {
		const address = await devicePush.claim(this.#kind);
		// A question asked as the device subscribed is answered by this instead.
		this.#generation++;
		if (!address) return false;
		try {
			await call<InvitePushState>(FRIEND_PUSH_API, 'PUT', { on: true, address, kind: this.#kind });
		} catch {
			await devicePush.release(this.#kind, true);
			return false;
		}
		this.on = true;
		this.#endpoint = address.endpoint;
		return true;
	}

	/** The account forgets this device, and the device's subscription goes unless Back to town has it. */
	async turnOff(): Promise<void> {
		const endpoint = this.#endpoint ?? devicePush.address?.endpoint;
		this.#generation++;
		this.on = false;
		this.#endpoint = undefined;
		try {
			if (endpoint) await call(FRIEND_PUSH_API, 'PUT', { on: false, endpoint, kind: this.#kind });
			await devicePush.release(this.#kind, true);
		} catch {
			// The account keeps the address: let the device's go, so pushes to it stop working.
			await devicePush.release(this.#kind);
		}
	}

	/** The device's address changed while on (Back to town let go of it): the account swaps it. */
	async #follow(): Promise<void> {
		const address = devicePush.address;
		const old = this.#endpoint;
		if (!this.on || !old || address?.endpoint === old) return;
		if (!address || !devicePush.has(this.#kind)) {
			this.on = false;
			this.#endpoint = undefined;
			return;
		}
		this.#endpoint = address.endpoint;
		try {
			await call(FRIEND_PUSH_API, 'PUT', { on: true, address, kind: this.#kind });
			await call(FRIEND_PUSH_API, 'PUT', { on: false, endpoint: old, kind: this.#kind });
		} catch {
			// Shown as on; the next Friends visit asks the account again.
		}
	}
}

export const invitePush = new AccountPush('invites');
/** This device for the account's groups' new games (plan M119), apart from invites. */
export const groupPush = new AccountPush('groups');
/** This device for questions about rulings (plan M159), apart from the rest. */
export const rulingPush = new AccountPush('rulings');
/** This device for new messages in the chats the account turned that on for. */
export const messagePush = new AccountPush('messages');
/** This device for the scheduled games the account goes to (plan M171). */
export const schedulePush = new AccountPush('scheduled');
/** This device for public games that suit the account's game alerts (plan M173). */
export const alertPush = new AccountPush('alerts');

/**
 * Signed out, with no other account in use after it: the device's address stops working unless
 * another account here still has it, so the account that turned any of these on reaches this
 * device no more. Switching accounts keeps each one's. Called from
 * friends.svelte.ts, which every screen has, as this file may not be loaded yet.
 */
export function releaseAccountPush(): Promise<void> {
	return devicePush.release(ACCOUNT_USES);
}
