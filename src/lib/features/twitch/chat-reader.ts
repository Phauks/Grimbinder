/**
 * Reads the streamer's own Twitch chat on their device
 * (https://dev.twitch.tv/docs/eventsub/handling-websocket-events/). What is said is handed on and
 * kept nowhere.
 */
import { twitch } from './twitch-account.svelte.ts';

const ADDRESS = 'wss://eventsub.wss.twitch.tv/ws';

/** Where Twitch may ask us to go on, as its docs write it: with what follows the `?` changed. */
const MOVES = [ADDRESS, 'wss://eventsub.wss.twitch.tv/'];

/** The address Twitch asked us to go on at; none for anywhere but its own chat server. */
function movedTo(asked: string | undefined): string | undefined {
	if (!asked || !URL.canParse(asked)) return;
	const { origin, pathname, search } = new URL(asked);
	const address = MOVES.find((known) => known === origin + pathname);
	return address && `${address}?${search.slice(1)}`;
}

/** Past the silence Twitch promises, the connection is taken for lost. */
const GRACE_MS = 5000;
const FIRST_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 60_000;

interface Message {
	metadata?: { message_type?: string };
	payload?: {
		session?: { id?: string; keepalive_timeout_seconds?: number | null; reconnect_url?: string };
		event?: { chatter_user_id?: string; message?: { text?: string } };
	};
}

export class ChatReader {
	readonly #heard: (viewer: string, text: string) => void;
	#socket: WebSocket | undefined;
	#silence: ReturnType<typeof setTimeout> | undefined;
	#retry: ReturnType<typeof setTimeout> | undefined;
	#quietMs = 10_000 + GRACE_MS;
	#attempt = 0;
	#stopped = false;

	constructor(heard: (viewer: string, text: string) => void) {
		this.#heard = heard;
		this.#open(ADDRESS);
	}

	stop(): void {
		this.#stopped = true;
		clearTimeout(this.#silence);
		clearTimeout(this.#retry);
		this.#socket?.close();
	}

	/** `moving`: Twitch asked us to another address, where the chat goes on without asking again. */
	#open(address: string, moving = false): void {
		const last = this.#socket;
		const socket = new WebSocket(address);
		this.#socket = socket;
		this.#listen();
		socket.addEventListener('message', ({ data }) => {
			if (this.#stopped || typeof data !== 'string') return;
			const { metadata, payload } = JSON.parse(data) as Message;
			if (socket === this.#socket) this.#listen();
			switch (metadata?.message_type) {
				case 'session_welcome': {
					const { id, keepalive_timeout_seconds: quiet } = payload?.session ?? {};
					if (quiet) this.#quietMs = quiet * 1000 + GRACE_MS;
					if (moving) last?.close();
					else if (id) void this.#subscribe(socket, id);
					return;
				}
				case 'session_reconnect': {
					// None we know: Twitch then closes this one, and a new connection asks again.
					const address = movedTo(payload?.session?.reconnect_url);
					if (address) this.#open(address, true);
					return;
				}
				case 'notification': {
					const { chatter_user_id: viewer, message } = payload?.event ?? {};
					if (viewer && message?.text) this.#heard(viewer, message.text);
					return;
				}
				// The streamer may have disconnected us at Twitch, which the check then notices.
				case 'revocation':
					this.stop();
					void twitch.check(true).catch(() => undefined);
			}
		});
		socket.addEventListener('close', () => {
			if (socket === this.#socket) this.#again();
		});
	}

	async #subscribe(socket: WebSocket, session: string): Promise<void> {
		try {
			const reply = await twitch.ask('POST', 'eventsub/subscriptions', (id) => ({
				type: 'channel.chat.message',
				version: '1',
				condition: { broadcaster_user_id: id, user_id: id },
				transport: { method: 'websocket', session_id: session }
			}));
			// Disconnected, or not allowed to read it: asking again wouldn't change that.
			if (!reply || reply.status === 403) return this.stop();
			if (!reply.ok) throw new Error(`Twitch: ${reply.status}`);
			this.#attempt = 0;
		} catch (error) {
			console.warn('twitch', error);
			if (socket === this.#socket) this.#again();
		}
	}

	/** Twitch says something at least this often; silence means the connection has gone. */
	#listen(): void {
		clearTimeout(this.#silence);
		this.#silence = setTimeout(() => this.#again(), this.#quietMs);
	}

	#again(): void {
		if (this.#stopped) return;
		clearTimeout(this.#silence);
		clearTimeout(this.#retry);
		const last = this.#socket;
		this.#socket = undefined;
		last?.close();
		this.#retry = setTimeout(
			() => this.#open(ADDRESS),
			Math.min(FIRST_WAIT_MS * 2 ** this.#attempt++, LONGEST_WAIT_MS)
		);
	}
}
