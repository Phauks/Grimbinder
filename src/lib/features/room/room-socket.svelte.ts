/**
 * One WebSocket to a live room, kept open: it says hello with this device's key on every
 * (re)connect and retries with backoff when the phone sleeps or the Wi-Fi drops ("Code
 * updates disconnect all WebSockets", 07-accounts-and-multi-device.md §4).
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { asCaller } from '#lib/features/account/account-api.ts';
import { randomHex } from '#lib/core/codes/random-hex.ts';
import {
	PING_AFTER_MS,
	PING_EVERY_MS,
	PONG_WITHIN_MS,
	ROOM_PING,
	ROOM_PONG
} from '#lib/core/sync/room-ping.ts';
import type { RefusedReason } from '#lib/core/sync/room-refused.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room.ts';
import { stoppedInMessage } from '#lib/core/sync/room-words.ts';
import { stoppedWords } from '#lib/features/words/stopped-words.svelte.ts';
import { setDiagnostic } from '#lib/features/errors/diagnostics.ts';
import { maintenance } from '#lib/features/maintenance/maintenance.svelte.ts';
import { setAdminWatching } from './admin-watching.svelte.ts';
import { movedRooms } from './move/moved-rooms.ts';
import { moving, type RoomSide } from './move/moving.svelte.ts';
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
/** How often a connection is looked at (`#check`). */
const PULSE_MS = 1_000;

export class RoomSocket {
	status = $state<RoomStatus>('connecting');
	/** Why the room turned this device away, when `status` is `refused`. */
	refusedReason = $state<RefusedReason | 'terms'>();
	/** How long the room last took to answer, in ms; none before its first answer, or cut off. */
	roundTrip = $state<number>();
	readonly #code: string;
	readonly #url: string;
	#hello: ClientMessage | undefined;
	readonly #onMessage: (message: ServerMessage) => void;
	readonly #onOpen: (() => void) | undefined;
	#ws: WebSocket | undefined;
	#retry: ReturnType<typeof setTimeout> | undefined;
	#attempt = 0;
	/** Waiting for `before`: nothing connects yet, whatever wakes it. */
	#held = false;
	#stopped = false;
	#unregister: () => void;
	/** The account this connection was opened with, null for none; undefined while finding out. */
	#as: string | null | undefined;
	readonly #unfollow: () => void;
	/** As the Storyteller or a player, who can go on in our app or their browser (move/). */
	readonly #side: RoomSide | undefined;
	#leaveSide: (() => void) | undefined;
	#voice: VoiceListener | undefined;
	/** When this connection last brought anything, was last asked, and was asked and hasn't answered. */
	#heardAt = 0;
	#pingedAt = 0;
	#askedAt: number | undefined;
	/** An earlier question went unanswered while this device slept. */
	#missed = false;
	#lookedAt = 0;
	/** The room answers pings. One on an older server doesn't, and is left alone. */
	#answers = false;
	#pulse: ReturnType<typeof setInterval> | undefined;

	/**
	 * `onOpen` runs after each hello, to resend what the room may have missed. `path` is the
	 * room's address, for another route to it (an admin's, plan J31). `before` is asked before
	 * the first word to the room: false, and this device never connects (`terms`). A group's voice
	 * channel (features/voice-channels) needs no `hello`: it knows the account.
	 */
	constructor(
		code: string,
		hello: ClientMessage | undefined,
		onMessage: (message: ServerMessage) => void,
		onOpen?: () => void,
		path = `/api/room/${code}`,
		before?: () => Promise<boolean>
	) {
		this.#url = `${location.origin.replace(/^http/, 'ws')}${path}`;
		this.#code = code;
		const as = hello?.type === 'hello' ? hello.role : undefined;
		this.#hello = hello;
		if (as === 'host' || as === 'player') {
			const place = movedRooms.of(code)?.place;
			this.#hello = { ...hello, ...(place && { place }) } as ClientMessage;
			this.#side = { code, role: as, send: (message) => this.send(message) };
			this.#leaveSide = moving.joined(this.#side);
		}
		this.#onMessage = onMessage;
		this.#onOpen = onOpen;
		// Diagnostics shows the role and connection state only: never the code, names or keys.
		const role = as ?? 'unknown';
		this.#unregister = setDiagnostic('errors.diag.roomStatus', () =>
			this.#stopped
				? undefined
				: `${role} ${this.status}${this.refusedReason ? ` (${this.refusedReason})` : ''}`
		);
		maintenance.inRoom(this, true);
		this.#unfollow = account.onChange(this.#asAccount);
		if (before) void this.#hold(before);
		else this.#connect();
		addEventListener('online', this.#reconnectNow);
		document.addEventListener('visibilitychange', this.#reconnectNow);
	}

	/** Says this too from the next hello on, and no longer what is undefined. */
	greet(part: Partial<Extract<ClientMessage, { type: 'hello' }>>): void {
		if (this.#hello) this.#hello = { ...this.#hello, ...part } as ClientMessage;
	}

	/**
	 * Sends now if connected; otherwise drops it (callers resend state on reconnect). Words for
	 * others with one the app stops are never sent, and a window says so (features/words).
	 */
	send(message: ClientMessage): boolean {
		const stopped = stoppedInMessage(message);
		if (stopped) {
			stoppedWords.show(stopped, 'text' in message ? message.text : '');
			return false;
		}
		if (this.#ws?.readyState !== WebSocket.OPEN) return false;
		this.#ws.send(JSON.stringify(message));
		// Into a connection that has been quiet: whether it still arrives is known soon.
		if (Date.now() - this.#heardAt > PONG_WITHIN_MS) this.#ask();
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
		this.#leaveSide?.();
		setAdminWatching(this, this.#code, false);
		maintenance.inRoom(this, false);
		this.#unregister();
		this.#unfollow();
		clearTimeout(this.#retry);
		clearInterval(this.#pulse);
		removeEventListener('online', this.#reconnectNow);
		document.removeEventListener('visibilitychange', this.#reconnectNow);
		this.#ws?.close(1000);
	}

	async #hold(before: () => Promise<boolean>): Promise<void> {
		this.#held = true;
		const go = await before();
		this.#held = false;
		if (go) return this.#connect();
		if (this.#stopped) return;
		this.status = 'refused';
		this.refusedReason = 'terms';
		this.#stopped = true;
	}

	#connect(): void {
		if (this.#stopped || this.#held) return;
		const ws = new WebSocket(asCaller(this.#url));
		this.#ws = ws;
		this.#as = undefined;
		void account.checked().then(() => {
			if (this.#ws === ws) this.#as ??= account.user?.id ?? null;
		});
		this.status = this.#attempt === 0 ? 'connecting' : 'offline';
		ws.onopen = () => {
			this.#attempt = 0;
			this.#heardAt = Date.now();
			this.#askedAt = undefined;
			this.#missed = false;
			this.#lookedAt = Date.now();
			if (this.#hello) ws.send(JSON.stringify(this.#hello));
			clearInterval(this.#pulse);
			this.#pulse = setInterval(() => this.#check(ws), PULSE_MS);
			if (this.#side) moving.opened(this.#side);
			this.#onOpen?.();
			this.#voice?.opened();
		};
		ws.onmessage = (event) => {
			if (this.#ws !== ws) return;
			this.#heardAt = Date.now();
			const asked = this.#askedAt;
			// Anything it brings shows it works, but only the answer has a round trip.
			this.#missed = false;
			if (event.data === ROOM_PONG) {
				this.#answers = true;
				this.#askedAt = undefined;
				if (asked !== undefined) this.roundTrip = this.#heardAt - asked;
				return;
			}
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
			if (this.#side && moving.hear(this.#side, message)) return;
			if (message.type === 'maintenance') maintenance.hear(message.maintenance);
			if (message.type === 'word-stopped') return stoppedWords.show(message.word);
			if (message.type === 'admin-watching') setAdminWatching(this, this.#code, message.on);
			// The room's own protocol doesn't list the call's messages, nor its stream's.
			if (/^(voice|stream)-/.test(message.type)) this.#voice?.receive(message);
			else this.#onMessage(message);
		};
		ws.onclose = () => this.#lost(ws);
	}

	/** Connection `ws` is gone: connects again, after a wait that grows with each try. */
	#lost(ws: WebSocket): void {
		if (this.#ws !== ws) return;
		clearInterval(this.#pulse);
		this.roundTrip = undefined;
		if (this.#stopped) return;
		this.#ws = undefined;
		this.status = 'offline';
		// Said again on the next hello, if it is still so.
		setAdminWatching(this, this.#code, false);
		const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** this.#attempt++);
		this.#retry = setTimeout(() => this.#connect(), delay);
	}

	/** Asks the room whether this connection still works; `#check` reads the answer. */
	#ask(): void {
		if (this.#askedAt !== undefined || this.#ws?.readyState !== WebSocket.OPEN) return;
		this.#pingedAt = this.#askedAt = Date.now();
		this.#ws.send(ROOM_PING);
	}

	/**
	 * A connection can die without closing (a phone that slept, or left the Wi-Fi), and the
	 * browser says nothing for minutes, while the room's messages go nowhere: one that doesn't
	 * answer is replaced.
	 */
	#check(ws: WebSocket): void {
		const now = Date.now();
		// This device slept since the last look, or a browser slowed its timers in the background:
		// an answer may be waiting to be read, so an open question is asked once more.
		const slept = now - this.#lookedAt > PULSE_MS * 3;
		this.#lookedAt = now;
		const quiet = now - Math.max(this.#heardAt, this.#askedAt ?? now) >= PONG_WITHIN_MS;
		const waited = this.#askedAt !== undefined && quiet;
		if (waited && this.#answers && (!slept || this.#missed)) {
			// Its own close event can take a minute to come, waiting for an answer to the close.
			ws.close();
			return this.#lost(ws);
		}
		if (slept && waited) {
			this.#missed = true;
			this.#askedAt = undefined;
		}
		const due = document.visibilityState === 'visible' && now - this.#pingedAt >= PING_EVERY_MS;
		if (slept || due || now - this.#heardAt >= PING_AFTER_MS) this.#ask();
	}

	/**
	 * A room learns whose device this is when it connects, so someone who signs in while they are
	 * in one connects again: until then it turns down what needs an account, such as a listing.
	 */
	readonly #asAccount = (user: { id: string } | undefined) => {
		const ws = this.#ws;
		if (!user || !ws || this.#stopped || this.#as === undefined || this.#as === user.id) return;
		clearInterval(this.#pulse);
		this.#attempt = 0;
		this.#connect();
		ws.close(1000);
	};

	readonly #reconnectNow = () => {
		if (this.#stopped || document.visibilityState === 'hidden') return;
		// Back on the screen, or on another network: it may have died meanwhile.
		if (this.#ws?.readyState === WebSocket.OPEN) return this.#ask();
		if (this.#ws?.readyState === WebSocket.CONNECTING) return;
		clearTimeout(this.#retry);
		this.#attempt = 0;
		this.#connect();
	};
}

/** A random 32-byte key in hex: this device's secret for one room. */
export function randomKey(): string {
	return randomHex(32);
}
