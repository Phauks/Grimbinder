/** Work that awaits and must not overlap for one key: each waits for the one before it. */
export class Turns {
	readonly #last = new Map<string, Promise<unknown>>();

	/** Runs `work` after what is under `key` already; at once without a key. */
	async take<T>(key: string | undefined, work: () => Promise<T>): Promise<T> {
		if (key === undefined) return work();
		const before = this.#last.get(key);
		const mine = before ? before.then(work, work) : work();
		this.#last.set(key, mine);
		try {
			return await mine;
		} finally {
			if (this.#last.get(key) === mine) this.#last.delete(key);
		}
	}
}
