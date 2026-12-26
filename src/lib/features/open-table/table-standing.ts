/**
 * What the device that runs the room does about its table at each word from the room: asks for
 * one, waits for it, or leaves once it was there and is put away. The room says other things
 * between the ask and the table, which must not read as put away.
 */
export class TableStanding {
	#asked = false;
	#stood = false;

	next(table: string | undefined): 'ask' | 'leave' | undefined {
		if (table) {
			this.#stood = true;
			return;
		}
		if (this.#stood) return 'leave';
		if (this.#asked) return;
		this.#asked = true;
		return 'ask';
	}

	/** Out of reach, so what was asked may never have arrived. */
	away(): void {
		this.#asked = false;
	}
}
