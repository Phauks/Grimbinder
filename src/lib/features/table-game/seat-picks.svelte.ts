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
	/** The offers standing, the newest last. More than one only while screens change places. */
	#offers: { seats: readonly number[]; most: number }[] = [];

	/**
	 * Offers these, up to `most` of them, with none tapped yet. Returns what takes the offer back.
	 * The next turn's screen is set up before the last one's is taken down, and a window that
	 * changes size draws the same turn in another place, so taking back an older offer changes
	 * nothing, and taking back the newest one leaves the one still standing.
	 */
	offer(seats: readonly number[], most = 1, chosen: readonly number[] = []): () => void {
		const mine = { seats, most };
		this.#offers.push(mine);
		this.#show(mine, chosen);
		return () => {
			const newest = this.#offers.at(-1) === mine;
			this.#offers = this.#offers.filter((o) => o !== mine);
			if (newest) this.#show(this.#offers.at(-1));
		};
	}

	#show(offer?: { seats: readonly number[]; most: number }, chosen: readonly number[] = []): void {
		this.offered = offer?.seats ?? [];
		this.#most = offer?.most ?? 1;
		this.chosen = chosen;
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
