/**
 * Starts and stops this device's camera no more often than it must. Pressing the camera button
 * quickly started it anew each time, several at once, and stopped it within the second, and some
 * laptops' camera drivers crash Windows when that happens (Dell's article 000223386). So only one
 * start runs at a time, and a camera turned off is kept a moment, sent and shown to nobody, in
 * case it is turned on again.
 */

/** How long a camera turned off still runs: well over the second those drivers need. */
export const KEEP_MS = 2000;

export class SpareCamera {
	#opening: { like: string; done: Promise<MediaStreamTrack> } | undefined;
	#kept:
		{ track: MediaStreamTrack; like: string; timer: ReturnType<typeof setTimeout> } | undefined;

	/**
	 * The camera kept or being started, if it was asked for `like` this (which camera, what is done
	 * to its picture); else what `open` gives.
	 */
	async get(like: string, open: () => Promise<MediaStreamTrack>): Promise<MediaStreamTrack> {
		while (this.#opening && this.#opening.like !== like) await this.#opening.done.catch(() => {});
		if (this.#opening) return this.#opening.done;
		const kept = this.#kept;
		if (kept?.like === like && kept.track.readyState === 'live') {
			clearTimeout(kept.timer);
			this.#kept = undefined;
			return kept.track;
		}
		this.drop();
		const done = open();
		this.#opening = { like, done };
		try {
			return await done;
		} finally {
			this.#opening = undefined;
		}
	}

	/** Turned off: stopped in a moment, unless `get` wants it first. */
	keep(track: MediaStreamTrack, like: string): void {
		if (this.#kept?.track === track) return;
		this.drop();
		this.#kept = { track, like, timer: setTimeout(() => this.drop(), KEEP_MS) };
	}

	/** Stops the one kept now: out of the call, or another is wanted. */
	drop(): void {
		if (!this.#kept) return;
		clearTimeout(this.#kept.timer);
		this.#kept.track.stop();
		this.#kept = undefined;
	}
}
