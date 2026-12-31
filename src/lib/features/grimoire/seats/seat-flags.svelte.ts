import { getContext, setContext, tick } from 'svelte';
import type { SeatId } from '#lib/core/model/index.ts';
import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';

/** The flags, the Supporter or Pro mark and the pronouns a seat's player shows, if any. */
type ShownOf = (seatId: SeatId) => { pronouns?: string; flags?: ShownFlags; mark?: PlanMark };

const KEY = Symbol('seat-flags');

/**
 * The flags, marks and pronouns on a board's seats: this device's room's, on the Storyteller's own board alone. A
 * board drawn anywhere else (Grim view, the final grimoire, History) has none, and neither has a
 * picture taken of the board, since it goes to people outside the game: `without` takes one with
 * them off.
 */
export function provideSeatFlags(watching: () => boolean): {
	shownOf: ShownOf;
	without: <T>(take: () => Promise<T>) => Promise<T>;
} {
	let off = $state(false);
	const shownOf: ShownOf = (seatId) => {
		const member =
			off || watching() ? undefined : roomHost().members.find((m) => m.seatId === seatId);
		return { pronouns: member?.pronouns, flags: member?.flags, mark: member?.mark };
	};
	setContext<ShownOf>(KEY, shownOf);
	return {
		shownOf,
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
