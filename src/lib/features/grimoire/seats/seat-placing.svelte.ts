/** A seat already placed but not added yet (a late player), shown at its spot. */
export interface PendingSeat {
	readonly position: number;
	readonly name: string;
}

/**
 * A new seat waiting for the Storyteller to tap where it goes (Trevor, 2026-10-16): Seating's
 * Add seat, or Add late player. Made while the board starts, since it watches Seating.
 */
export class SeatPlacing {
	#adds = $state<((position: number) => void) | undefined>();
	/** It came from Seating's Add seat. */
	#fromSeating = $state(false);
	/** Seats already placed but not added yet (late players), shown at their spots. */
	pending = $state<readonly PendingSeat[]>([]);

	/** `arranging`: whether Seating is on. */
	constructor(arranging: () => boolean) {
		// Seating's Done beside the board also ends a seat still waiting for its place, so its
		// Cancel and the spots between seats go with it (Trevor, 2026-12-17).
		$effect(() => {
			if (!arranging() && this.#fromSeating) this.cancel();
		});
	}

	/** A seat is waiting for its place. */
	get active(): boolean {
		return this.#adds !== undefined;
	}

	/** Waits for a place, then calls `add` with it. */
	start(add: (position: number) => void, pending: readonly PendingSeat[] = []): void {
		this.#adds = add;
		this.#fromSeating = false;
		// No hint over the board: it covers where the Storyteller is about to tap (Trevor,
		// 2026-11-02); the spots between neighbours show where a seat can go.
		this.pending = pending;
	}

	/** Seating's Add seat: as `start`, ended by Seating's Done too. */
	startInSeating(add: (position: number) => void): void {
		this.start(add);
		this.#fromSeating = true;
	}

	cancel(): void {
		this.#adds = undefined;
		this.#fromSeating = false;
	}

	/** The spot tapped: the seat goes there. */
	place(position: number): void {
		const add = this.#adds;
		this.cancel();
		add?.(position);
	}
}
