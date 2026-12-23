import { getContext, setContext, tick } from 'svelte';
import type { SeatId } from '#lib/core/model/index.ts';
import type { ShownFlags } from '#lib/core/profile/flags.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';

/** The flags a seat's player shows, if any. */
type FlagsOf = (seatId: SeatId) => ShownFlags | undefined;

const KEY = Symbol('seat-flags');

/**
 * The flags on a board's seats: this device's room's, on the Storyteller's own board alone. A
 * board drawn anywhere else (Grim view, the final grimoire, History) has none, and neither has a
 * picture taken of the board, since it goes to people outside the game: `without` takes one with
 * the flags off.
 */
export function provideSeatFlags(watching: () => boolean): {
	without: <T>(take: () => Promise<T>) => Promise<T>;
} {
	let off = $state(false);
	setContext<FlagsOf>(KEY, (seatId) =>
		off || watching() ? undefined : roomHost().members.find((m) => m.seatId === seatId)?.flags
	);
	return {
		async without(take) {
			off = true;
			await tick();
			try {
				return await take();
			} finally {
				off = false;
			}
		}
	};
}

/** The board's seat flags; none outside a board. */
export function seatFlagsOf(): FlagsOf {
	return getContext<FlagsOf | undefined>(KEY) ?? (() => undefined);
}
