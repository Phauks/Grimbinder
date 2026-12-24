import { answerPings } from './room-sockets.ts';

/** What a room does for the connection of every device, before it reads what the device says. */
export class DeviceSockets {
	readonly #busy = new WeakMap<WebSocket, Promise<void>>();

	constructor(ctx: DurableObjectState) {
		answerPings(ctx);
	}

	/**
	 * Runs `read` for a message from `ws`: at once, or in turn while the room doesn't know it yet.
	 * A device sends what it wants next right behind its hello (its call, its answers), while the
	 * room may still be asking its account whether it may join. Those wait for the hello, or the
	 * room would take them for a stranger's and drop them: a device whose `voice-ready` was dropped
	 * got no chat and no call until it connected again. In memory only: a room with a hello under
	 * way doesn't sleep.
	 */
	take(ws: WebSocket, read: () => Promise<void>): Promise<void> {
		const before = this.#busy.get(ws);
		if (!before && ws.deserializeAttachment()) return read();
		const turn = (before ?? Promise.resolve()).then(read);
		const done = turn
			.catch(() => {})
			.then(() => {
				if (this.#busy.get(ws) === done) this.#busy.delete(ws);
			});
		this.#busy.set(ws, done);
		return turn;
	}
}
