/**
 * The app's line to its account's messages (`GET /api/messages/live`): open while the app is on
 * the screen, and opened again after a break, waiting a little longer each time.
 */
import { asCaller } from '#lib/features/account/account-api.ts';
import {
	MESSAGES_LIVE_API,
	type LiveEvent
} from '#lib/core/protocol/messages/messages-protocol.ts';

const FIRST_WAIT_MS = 2000;
const LONGEST_WAIT_MS = 60_000;

export class LiveMessages {
	#socket: WebSocket | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#wait = FIRST_WAIT_MS;
	/** It was open before, so something may have been missed since. */
	#broke = false;

	constructor(
		private readonly onEvent: (event: LiveEvent) => void,
		private readonly onBack: () => void
	) {}

	start(): void {
		if (this.#socket || this.#timer) return;
		const socket = new WebSocket(
			asCaller(`${location.origin.replace(/^http/, 'ws')}${MESSAGES_LIVE_API}`)
		);
		this.#socket = socket;
		socket.onopen = () => {
			this.#wait = FIRST_WAIT_MS;
			if (this.#broke) this.onBack();
			this.#broke = false;
		};
		socket.onmessage = (event) => {
			try {
				this.onEvent(JSON.parse(event.data as string) as LiveEvent);
			} catch {
				// Not an event this build knows: the next list has what it said.
			}
		};
		socket.onclose = () => {
			if (this.#socket !== socket) return;
			this.#socket = undefined;
			this.#broke = true;
			this.#timer = setTimeout(() => {
				this.#timer = undefined;
				this.start();
			}, this.#wait);
			this.#wait = Math.min(this.#wait * 2, LONGEST_WAIT_MS);
		};
	}

	stop(): void {
		clearTimeout(this.#timer);
		this.#timer = undefined;
		const socket = this.#socket;
		this.#socket = undefined;
		this.#wait = FIRST_WAIT_MS;
		this.#broke = false;
		socket?.close();
	}
}
