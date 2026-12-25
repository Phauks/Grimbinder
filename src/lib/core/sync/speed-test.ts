/**
 * Test speed: how fast this device's connection is each way, by sending and fetching random bytes
 * (worker/speed.ts). Starts small and goes on to more only while it is over too soon to tell, so
 * a slow connection is not kept busy for long. Runs only when someone asks: it takes the
 * connection from the call for a few seconds.
 */

/** How many bytes each step moves. */
export const SPEED_STEPS: readonly number[] = [100_000, 1_000_000, 8_000_000];

/** The most the server sends or takes at once. */
export const MAX_SPEED_BYTES = Math.max(...SPEED_STEPS);

/** A step that took this long says enough. */
const LONG_ENOUGH_MS = 400;

/** What moves bytes one way: how long `bytes` took, in ms. */
export type Move = (bytes: number) => Promise<number>;

/** The speed one way in megabits a second (Mbps), as internet providers give it. */
export async function speedOf(move: Move): Promise<number> {
	let speed = 0;
	for (const bytes of SPEED_STEPS) {
		const ms = Math.max(1, await move(bytes));
		speed = (bytes * 8) / 1000 / ms;
		if (ms >= LONG_ENOUGH_MS) break;
	}
	return speed;
}

/** `speed` as it is shown: whole from 10 up, else one decimal, and never 0 for a slow one. */
export function roundSpeed(speed: number): number {
	return speed >= 10 ? Math.round(speed) : Math.max(0.1, Math.round(speed * 10) / 10);
}
