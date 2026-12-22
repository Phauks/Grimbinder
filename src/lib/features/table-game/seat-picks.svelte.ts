import { untrack } from 'svelte';

/**
 * What a turn asks the table to be tapped for: the seats (or the cards in the middle) it offers,
 * how many of them, and those tapped so far. The turn says what it offers and reads the picks;
 * the ring round it (TableGameScreen's `seats` and `onseat`) shows and changes them, so the
 * two never hold a choice each.
 */
export class SeatPicks {
	offered = $state.raw<readonly number[]>([]);
	chosen = $state.raw<readonly number[]>([]);
	#most = 1;

	/**
	 * Offers these, up to `most` of them, with none tapped yet. Returns what takes the offer back:
	 * it does nothing once another turn has made its own, because the next turn's screen is
	 * set up before the last one's is taken down.
	 */
	offer(offered: readonly number[], most = 1, chosen: readonly number[] = []): () => void {
		const mine = [...offered];
		this.offered = mine;
		this.#most = most;
		this.chosen = chosen;
		return () => {
			if (untrack(() => this.offered) !== mine) return;
			this.offered = [];
			this.chosen = [];
		};
	}

	/** Taps one: chosen, or no longer; one more than `most` drops the first. */
	toggle(at: number): void {
		if (!this.offered.includes(at)) return;
		this.chosen = this.chosen.includes(at)
			? this.chosen.filter((c) => c !== at)
			: [...this.chosen, at].slice(-this.#most);
	}

	/** How a seat shows itself while the turn asks for a tap (RingSeat). */
	seat(at: number): { picked?: boolean; disabled?: boolean } {
		if (!this.offered.length) return {};
		return { picked: this.chosen.includes(at), disabled: !this.offered.includes(at) };
	}
}
