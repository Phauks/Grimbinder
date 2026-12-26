/**
 * This device's one push subscription, shared by everything that alerts with the app closed:
 * Back to town (plan U12) and news of a slow game (plan M198) (both
 * `features/room/call-town-push.svelte.ts`), game invites (plan F8) and
 * groups' new games (plan M119), new messages, scheduled games (plan M171) and game alerts (plan M173) (all five
 * `features/friends/invite-push.svelte.ts`).
 * A browser keeps one subscription per app, so each use claims it and lets it go; it is cancelled
 * only once no use wants it, and turning one on never turns the other on.
 */
import { parsePushAddress, type PushAddress } from '#lib/core/sync/web-push.ts';
import { needsHomeScreen, thisBrowser } from '#lib/features/settings/data/keep-data.ts';
import { ownApp } from '#lib/ui/own-app.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { fetchJson } from '#lib/ui/fetch.ts';
import { parsePushUses, USES_KEY, type PushUse } from './push-uses.ts';

/** Why a push switch can't be turned on here; undefined when it can. */
export type PushBlocked = 'home-screen' | 'unsupported' | 'denied';

/** Whether another account on this device still wants its notifications. */
const wantedByAnother = async (): Promise<boolean> =>
	(await import('./push-others.ts')).wantedByAnother();

function canPush(): boolean {
	return (
		typeof window !== 'undefined' &&
		// No web engine an app can use gets notifications this way, though Windows' says it does.
		!ownApp() &&
		'serviceWorker' in navigator &&
		'PushManager' in window &&
		'Notification' in window
	);
}

/** The key phones subscribe with, from the Worker (worker/push.ts). */
async function serverKey(): Promise<string> {
	const { response, body } = await fetchJson('/api/push-key');
	const key = (body as { key?: unknown } | undefined)?.key;
	if (!response.ok || typeof key !== 'string') throw new Error(`Push key: ${response.status}`);
	return key;
}

class DevicePush {
	/** This device's push address while any use has it. */
	address = $state.raw<PushAddress>();
	#uses = $state.raw<PushUse[]>([]);
	#permission = $state<NotificationPermission>(canPush() ? Notification.permission : 'default');
	readonly #listeners = new Set<() => void>();

	/** Settled once this device's uses are read. */
	readonly #ready: Promise<void>;

	constructor() {
		// Read once the app is running, and never in its way: a throw here would stop every
		// screen that imports this from loading.
		this.#ready = Promise.resolve().then(async () => {
			if (!canPush()) return;
			try {
				const registration = await navigator.serviceWorker.getRegistration();
				const subscription = (await registration?.pushManager?.getSubscription()) ?? undefined;
				const stored = readStored(USES_KEY);
				const mine = !!subscription && !stored && !(await wantedByAnother());
				this.#uses = parsePushUses(stored, mine);
				this.#set(subscription);
			} catch {
				// No service worker yet: every use shows as off.
			}
		});
	}

	get blocked(): PushBlocked | undefined {
		if (!canPush()) return needsHomeScreen(thisBrowser()) ? 'home-screen' : 'unsupported';
		if (this.#permission === 'denied') return 'denied';
		return undefined;
	}

	get granted(): boolean {
		return this.#permission === 'granted';
	}

	/** Whether `use` has this device's subscription. */
	has(use: PushUse): boolean {
		return this.#uses.includes(use);
	}

	/** Called whenever the address or a use changes. */
	listen(listener: () => void): () => void {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}

	/**
	 * Subscribes this device for `use` and returns its address, or undefined when the browser
	 * refused. Asks the browser, so call it from a tap (iOS allows the prompt only then).
	 */
	async claim(use: PushUse): Promise<PushAddress | undefined> {
		if (this.blocked) return undefined;
		try {
			this.#permission = await Notification.requestPermission();
			if (this.#permission !== 'granted') return undefined;
			const registration = await navigator.serviceWorker.ready;
			const subscription =
				(await registration.pushManager.getSubscription()) ??
				(await registration.pushManager.subscribe({
					userVisibleOnly: true,
					applicationServerKey: await serverKey()
				}));
			const added = !this.has(use);
			if (added) this.#setUses([...this.#uses, use]);
			this.#set(subscription, added);
			return this.address;
		} catch {
			return undefined;
		}
	}

	/**
	 * `use` lets the subscription go, and its address stops working, so nobody it was given to
	 * (a room, the account) can reach this device for that use any more. When another use still
	 * wants it, the device subscribes again at once, with a new address, which that use hands on
	 * (listen). `forgotten`: everyone given the address for `use` already forgot it (the account,
	 * for invites), so another use keeps the same address. So it is too while another account on
	 * this device wants its notifications there: what `use` gave it to is told, and the server
	 * forgets an account that is signed out of (worker/friends/push-devices.ts).
	 */
	async release(use: PushUse | readonly PushUse[], forgotten = false): Promise<void> {
		await this.#ready;
		const gone = [use].flat();
		const rest = this.#uses.filter((other) => !gone.includes(other));
		if (rest.length === this.#uses.length) return;
		this.#setUses(rest);
		if ((rest.length && forgotten) || (await wantedByAnother())) {
			this.#notify();
			return;
		}
		let next: PushSubscription | undefined;
		try {
			const registration = await navigator.serviceWorker.getRegistration();
			await (await registration?.pushManager.getSubscription())?.unsubscribe();
			if (rest.length && registration && this.granted) {
				next = await registration.pushManager.subscribe({
					userVisibleOnly: true,
					applicationServerKey: await serverKey()
				});
			}
		} catch {
			// Off here all the same; whoever kept the address forgets it at the next push.
		}
		this.#set(next, true);
	}

	#setUses(uses: PushUse[]): void {
		this.#uses = uses;
		writeStored(USES_KEY, uses);
	}

	#set(subscription: PushSubscription | undefined, changed = false): void {
		const address = subscription ? parsePushAddress(subscription.toJSON()) : undefined;
		if (address?.endpoint !== this.address?.endpoint) {
			this.address = address;
			changed = true;
		}
		if (changed) this.#notify();
	}

	#notify(): void {
		for (const listener of this.#listeners) listener();
	}
}

export const devicePush = new DevicePush();
