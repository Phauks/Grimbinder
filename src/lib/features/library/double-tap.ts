/**
 * Double taps on Library rows, like Finder (Trevor, 2026-10-18: "require double clicking to enter
 * a folder or file"). Timed here rather than with `dblclick`, so a double tap on a touchscreen
 * opens the same way. A double tap is two taps on one row with nothing between: a press anywhere
 * else, or a key, starts over, so a row tapped, renamed and tapped again quickly is only selected.
 * Rows carry `data-row-key`.
 */
export class DoubleTap {
	static readonly MS = 450;
	#last: { key: string; at: number } | undefined;

	/** Whether this tap on the row `key` is the second of a double tap. */
	tap(key: string, event: Event): boolean {
		const at = event.timeStamp;
		const double = this.#last?.key === key && at - this.#last.at < DoubleTap.MS;
		this.#last = double ? undefined : { key, at };
		return double;
	}

	/** For the window's pointerdown and keydown, in the capture phase. */
	readonly interrupt = (event: Event) => {
		if (!this.#last) return;
		const row = event.target instanceof Element ? event.target.closest('[data-row-key]') : null;
		if (event.type === 'keydown' || row?.getAttribute('data-row-key') !== this.#last.key)
			this.#last = undefined;
	};
}
