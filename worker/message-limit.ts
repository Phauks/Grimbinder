/**
 * How many messages one device may send a room: `BURST` at once, and `PER_SECOND` after that.
 * Far above what the app sends (a tap is a message, and a reconnect a handful), so only a
 * device that floods the room meets it. Kept in memory: a room that slept has nothing to limit.
 */
const BURST = 300;
const PER_SECOND = 30;

export class MessageLimit {
	readonly #sent = new WeakMap<WebSocket, { left: number; at: number }>();

	/** Whether this message is within the limit. Counts it. */
	allows(ws: WebSocket, now: number): boolean {
		const before = this.#sent.get(ws) ?? { left: BURST, at: now };
		const left = Math.min(BURST, before.left + ((now - before.at) / 1000) * PER_SECOND);
		const allowed = left >= 1;
		this.#sent.set(ws, { left: allowed ? left - 1 : left, at: now });
		return allowed;
	}
}
