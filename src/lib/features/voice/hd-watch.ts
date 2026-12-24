/**
 * Watches a device send its HD picture, and says when that is too much for it
 * (core/sync/hd-strain.ts): sent-camera.ts then goes back to the usual large one.
 */
import {
	isStrained,
	sentLook,
	STRAINED_LOOKS,
	STRAIN_MS,
	type SentEntry,
	type SentLook
} from '#lib/core/sync/hd-strain.ts';

type Watched = Pick<RTCRtpSender, 'getStats'>;

export class HdWatch {
	readonly #strained: () => void;
	#sender: Watched | undefined;
	#timer: ReturnType<typeof setInterval> | undefined;
	#before: { look: SentLook; at: number } | undefined;
	#looks = 0;

	constructor(strained: () => void) {
		this.#strained = strained;
	}

	/** Watches `sender`, which sends HD now, or nothing. */
	follow(sender: Watched | undefined): void {
		if (sender === this.#sender) return;
		clearInterval(this.#timer);
		this.#sender = sender;
		this.#before = undefined;
		this.#looks = 0;
		if (sender) this.#timer = setInterval(() => void this.#look(sender), STRAIN_MS);
	}

	async #look(sender: Watched): Promise<void> {
		const report = await sender.getStats().catch(() => undefined);
		// Stopped, or another connection's, while the browser counted.
		if (!report || sender !== this.#sender) return;
		const look = sentLook(report.values() as Iterable<SentEntry>);
		const [before, at] = [this.#before, performance.now()];
		this.#before = look && { look, at };
		const strained = look && before && isStrained(before.look, look, (at - before.at) / 1000);
		this.#looks = strained ? this.#looks + 1 : 0;
		if (this.#looks >= STRAINED_LOOKS) this.#strained();
	}
}
