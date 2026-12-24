/**
 * One WebSocket to a live room, kept open: it says hello with this device's key on every
 * (re)connect and retries with backoff when the phone sleeps or the Wi-Fi drops ("Code
 * updates disconnect all WebSockets", 07-accounts-and-multi-device.md §4).
 */
import { toHex } from '#lib/core/codes/hash.ts';
import type { ClientMessage, RefusedReason, ServerMessage } from '#lib/core/sync/room.ts';
import { setDiagnostic } from '#lib/features/errors/diagnostics.ts';
import { setAdminWatching } from './admin-watching.svelte.ts';
import { lookForNewerBuild } from './newer-build.ts';

export type RoomStatus = 'connecting' | 'open' | 'offline' | 'refused' | 'closed';

/**
 * Online play's call (features/voice) riding a room's socket, so a device keeps one socket per
 * room: it hears the room's `voice-*` messages, and each (re)open, to ask for voice again.
 */
export interface VoiceListener {
	receive(message: ServerMessage): void;
	opened(): void;
	/** The device is leaving the room, while the last words still get through. */
	stopping?(): void;
}

const MAX_BACKOFF_MS = 15_000;

export class RoomSocket {
	status = $state<RoomStatus>('connecting');
	/** Why the room turned this device away, when `status` is `refused`. */
	refusedReason = $state<RefusedReason>();
	readonly #code: string;
	readonly #url: string;
	readonly #hello: ClientMessage;
	readonly #onMessage: (message: ServerMessage) => void;
	readonly #onOpen: (() => void) | undefined;
	#ws: WebSocket | undefined;
	#retry: ReturnType<typeof setTimeout> | undefined;
	#attempt = 0;
	#stopped = false;
	#unregister: () => void;
	#voice: VoiceListener | undefined;

	/**
	 * `onOpen` runs after each hello, to resend what the room may have missed. `path` is the
	 * room's address, for another route to it (an admin's, plan J31).
	 */
	constructor(
		code: string,
		hello: ClientMessage,
		onMessage: (message: ServerMessage) => void,
		onOpen?: () => void,
		path = `/api/room/${code}`
	) {
		this.#url = `${location.origin.replace(/^http/, 'ws')}${path}`;
		this.#code = code;
		this.#hello = hello;
		this.#onMessage = onMessage;
		this.#onOpen = onOpen;
		// Diagnostics shows the role and connection state only: never the code, names or keys.
		const role = hello.type === 'hello' ? hello.role : 'unknown';
		this.#unregister = setDiagnostic('errors.diag.roomStatus', () =>
			this.#stopped
				? undefined
				: `${role} ${this.status}${this.refusedReason ? ` (${this.refusedReason})` : ''}`
		);
		this.#connect();
		addEventListener('online', this.#reconnectNow);
		document.addEventListener('visibilitychange', this.#reconnectNow);
	}

	/** Sends now if connected; otherwise drops it (callers resend state on reconnect). */
	send(message: ClientMessage): boolean {
		if (this.#ws?.readyState !== WebSocket.OPEN) return false;
		this.#ws.send(JSON.stringify(message));
		return true;
	}

	/** Hands the room's voice messages to `listener` until the returned function is called. */
	listenForVoice(listener: VoiceListener): () => void {
		this.#voice = listener;
		if (this.#ws?.readyState === WebSocket.OPEN) listener.opened();
		return () => {
			if (this.#voice === listener) this.#voice = undefined;
		};
	}

	stop(): void {
		this.#voice?.stopping?.();
		this.#stopped = true;
		setAdminWatching(this, this.#code, false);
		this.#unregister();
		clearTimeout(this.#retry);
		removeEventListener('online', this.#reconnectNow);
		document.removeEventListener('visibilitychange', this.#reconnectNow);
		this.#ws?.close(1000);
	}

	#connect(): void {
		if (this.#stopped) return;
		const ws = new WebSocket(this.#url);
		this.#ws = ws;
		this.status = this.#attempt === 0 ? 'connecting' : 'offline';
		ws.onopen = () => {
			this.#attempt = 0;
			ws.send(JSON.stringify(this.#hello));
			this.#onOpen?.();
			this.#voice?.opened();
		};
		ws.onmessage = (event) => {
			let message: ServerMessage;
			try {
				message = JSON.parse(String(event.data));
			} catch {
				return;
			}
			if (message.type === 'refused') {
				this.status = 'refused';
				this.refusedReason = message.reason;
				this.#stopped = true;
				// The room needs a newer build: look for it now, so the update prompt shows.
				if (message.reason === 'too-old') lookForNewerBuild();
			} else if (message.type === 'closed') {
				this.status = 'closed';
				this.#stopped = true;
			} else {
				this.status = 'open';
			}
			if (message.type === 'admin-watching') setAdminWatching(this, this.#code, message.on);
			// The room's own protocol doesn't list the call's messages.
			if ((message.type as string).startsWith('voice-')) this.#voice?.receive(message);
			else this.#onMessage(message);
		};
		ws.onclose = () => {
			if (this.#ws !== ws || this.#stopped) return;
			this.status = 'offline';
			// Said again on the next hello, if it is still so.
			setAdminWatching(this, this.#code, false);
			const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** this.#attempt++);
			this.#retry = setTimeout(() => this.#connect(), delay);
		};
	}

	readonly #reconnectNow = () => {
		if (this.#stopped || document.visibilityState === 'hidden') return;
		if (this.#ws && this.#ws.readyState <= WebSocket.OPEN) return;
		clearTimeout(this.#retry);
		this.#attempt = 0;
		this.#connect();
	};
}

/** A random 32-byte key in hex: this device's secret for one room. */
export function randomKey(): string {
	return toHex(crypto.getRandomValues(new Uint8Array(32)));
}
