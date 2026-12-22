import type { ClockView } from '#lib/core/one-night/table-votes.ts';
import type { RoundClock } from '#lib/core/word-games/table.ts';

/** A clock the room keeps, as this device runs it: from when the room's word of it came in. */
export const roomClock = (clock: ClockView, received: number): RoundClock =>
	clock.running ? { left: clock.left, since: received } : { left: clock.left };
