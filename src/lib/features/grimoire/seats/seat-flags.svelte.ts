import { getContext, setContext, tick } from 'svelte';
import type { SeatId } from '#lib/core/model/index.ts';
import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';

/** The flags and the Supporter or Pro mark a seat's player shows, if any. */
type ShownOf = (seatId: SeatId) => { flags?: ShownFlags; mark?: PlanMark };

const KEY = Symbol('seat-flags');

/**
 * The flags and marks on a board's seats: this device's room's, on the Storyteller's own board alone. A
 * board drawn anywhere else (Grim view, the final grimoire, History) has none, and neither has a
 * picture taken of the board, since it goes to people outside the game: `without` takes one with
 * them off.
 */
export function provideSeatFlags(watching: () => boolean): {
	without: <T>(take: () => Promise<T>) => Promise<T>;
} {
	let off = $state(false);
	setContext<ShownOf>(KEY, (seatId) => {
		const member =
			off || watching() ? undefined : roomHost().members.find((m) => m.seatId === seatId);
		return { flags: member?.flags, mark: member?.mark };
	});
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

/** What the board's seats show; nothing outside a board. */
export function seatShownOf(): ShownOf {
	return getContext<ShownOf | undefined>(KEY) ?? (() => ({}));
}
