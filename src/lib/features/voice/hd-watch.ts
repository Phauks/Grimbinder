/**
 * Watches a device send its large picture, and says when that is too much for it, or when it has
 * room for a larger one (core/sync/hd-strain.ts): sent-camera.ts then changes the size.
 */
import type { Lines } from '#lib/core/sync/call-upload.ts';
import {
	EASY_LOOKS,
	isEasy,
	isStrained,
	sentLook,
	SLOW_LOOKS,
	STRAINED_LOOKS,
	STRAIN_MS,
	type SentEntry,
	type SentLook
} from '#lib/core/sync/hd-strain.ts';

type Watched = Pick<RTCRtpSender, 'getStats'>;

export interface HdNews {
	/** This size is too much for the device or its connection. */
	strained(): void;
	/** It has room for a larger one. */
	easy(): void;
}

export class HdWatch {
	readonly #news: HdNews;
	#sender: Watched | undefined;
	#lines: Lines | undefined;
	#timer: ReturnType<typeof setInterval> | undefined;
	#before: { look: SentLook; at: number } | undefined;
	/** Looks in a row that found it so. */
	#row = { strained: 0, slow: 0, easy: 0 };

	constructor(news: HdNews) {
		this.#news = news;
	}

	/** Watches `sender`, which sends a picture of `lines` now, or nothing. */
	follow(sender: Watched | undefined, lines?: Lines): void {
		if (sender === this.#sender && lines === this.#lines) return;
		clearInterval(this.#timer);
		this.#sender = sender;
		this.#lines = lines;
		this.#before = undefined;
		this.#row = { strained: 0, slow: 0, easy: 0 };
		if (sender) this.#timer = setInterval(() => void this.#look(sender, lines), STRAIN_MS);
	}

	async #look(sender: Watched, lines: Lines | undefined): Promise<void> {
		const report = await sender.getStats().catch(() => undefined);
		// Stopped, another connection's or another size, while the browser counted.
		if (!report || sender !== this.#sender || lines !== this.#lines) return;
		const look = sentLook(report.values() as Iterable<SentEntry>);
		const [before, at] = [this.#before, performance.now()];
		this.#before = look && { look, at };
		const since = before && (at - before.at) / 1000;
		const found = {
			strained: !!look && !!before && isStrained(before.look, look, since!),
			// Below 1080 the browser's own shrinking does as well.
			slow: lines === 1080 && look?.heldBack === 'bandwidth',
			easy: !!look && !!before && isEasy(before.look, look, since!)
		};
		const row = this.#row;
		for (const what of ['strained', 'slow', 'easy'] as const)
			row[what] = found[what] ? row[what] + 1 : 0;
		if (row.strained === STRAINED_LOOKS || row.slow === SLOW_LOOKS) this.#news.strained();
		else if (row.easy === EASY_LOOKS) this.#news.easy();
	}
}
