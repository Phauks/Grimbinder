/**
 * How fast one device may send to its room. A device caught in a loop costs money on every
 * message (each one is read, stored and sent on to everyone), so past the limit the room takes no
 * more from it until it slows down. Far above play: a phone sends a message per tap.
 */

/** Messages a device may send at once, such as after reconnecting. */
export const BURST = 200;
/** Messages a second it may keep sending after that. */
export const PER_SECOND = 10;

interface Allowance {
	left: number;
	at: number;
	/** Its loop was logged; once is enough. */
	told?: boolean;
}

/**
 * Each socket's allowance, in memory only: a room that sleeps long enough to forget it wasn't
 * being flooded.
 */
const allowances = new WeakMap<WebSocket, Allowance>();

/** Counts this message, and says whether the room should ignore it. */
export function tooMany(ws: WebSocket, role = 'new', now = Date.now()): boolean {
	const before = allowances.get(ws) ?? { left: BURST, at: now };
	const left = Math.min(BURST, before.left + ((now - before.at) / 1000) * PER_SECOND);
	const over = left < 1;
	// An error, so it shows among the Worker's issues: something in the app is looping.
	if (over && !before.told) console.error('room flooded by one device', role);
	allowances.set(ws, {
		left: over ? left : left - 1,
		at: now,
		told: before.told || over
	});
	return over;
}
