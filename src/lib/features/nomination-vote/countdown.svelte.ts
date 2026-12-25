import { untrack } from 'svelte';
import type { NominationVoteView } from '#lib/core/sync/room.ts';

type Counted = Partial<Pick<NominationVoteView, 'voteId' | 'startsIn'>>;

/**
 * The 3, 2, 1 at the start of a nomination (Trevor, 2026-12-24). The room says how much of it is
 * left as it sends the vote, and this device counts that down on its own clock, so every device
 * shows the same number and one that opens late joins in where it is.
 */
export class Countdown {
	/** 3, 2, 1, then 0 once it is over. */
	left = $state(0);

	/** From a component's or board's setup. */
	constructor(vote: () => Counted | undefined) {
		const id = $derived(vote()?.voteId);
		$effect(() => {
			// Once for each vote: a hand going up sends it again, with less left.
			const startsIn = id === undefined ? 0 : untrack(() => vote()?.startsIn ?? 0);
			const until = Date.now() + startsIn;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const tick = () => {
				const ms = until - Date.now();
				this.left = Math.max(0, Math.ceil(ms / 1000));
				if (ms > 0) timer = setTimeout(tick, ms % 1000 || 1000);
			};
			tick();
			return () => clearTimeout(timer);
		});
	}
}
