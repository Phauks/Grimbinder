import type { PictureState } from '../../src/lib/core/protocol/pictures/picture-check.ts';

/** How long a room goes on showing a picture without asking again. */
export const SEEN_FINE_MS = 5 * 60_000;

/**
 * The pictures a room found fine a moment ago. Every check is answered by one object for the whole
 * app, and ten people opening a table with 90 pictures face up would ask it 900 times at once, so
 * a room asks once for all of them. Kept in memory only.
 */
export class SeenFine {
	readonly #asked = new Map<string, { until: number; state: Promise<PictureState> }>();
	readonly #always = new Set<string>();

	/** What is known of this picture, asked again once that is a few minutes old. */
	async state(hash: string, ask: () => Promise<PictureState>): Promise<PictureState> {
		if (this.#always.has(hash)) return ask();
		const before = this.#asked.get(hash);
		if (before && before.until > Date.now()) return before.state;
		const asked = { until: Date.now() + SEEN_FINE_MS, state: ask() };
		this.#asked.set(hash, asked);
		const forget = () => void (this.#asked.get(hash) === asked && this.#asked.delete(hash));
		try {
			const state = await asked.state;
			if (state !== 'fine') forget();
			return state;
		} catch (error) {
			forget();
			throw error;
		}
	}

	/** An admin is looking at it, so it is asked about each time from now on. */
	askAlways(hash: string): void {
		this.#always.add(hash);
		this.#asked.delete(hash);
	}

	clear(): void {
		this.#asked.clear();
	}
}
