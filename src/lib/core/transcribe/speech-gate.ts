/**
 * The speech gate: cuts one speaker's 16 kHz audio into clips of speech, so only speech reaches
 * a model. Whisper can invent words in silence ("Careless Whisper", arxiv.org/abs/2402.08021),
 * and per-line models bill by audio minute. A window is speech when its loudness (RMS) is over
 * the threshold; a clip starts after a short run of speech and ends after a pause.
 */
import { MODEL_RATE } from './pcm.ts';

export interface GateOptions {
	/** RMS over which a 20 ms window counts as speech (of 32,768). */
	threshold: number;
	/** Speech this long in a row starts a clip. */
	startMs: number;
	/** A pause this long ends it. */
	pauseMs: number;
	/** Audio kept from before the start, so the first syllable isn't cut. */
	beforeMs: number;
	/** A clip is cut here even mid-speech, so long speeches still come through. */
	longestMs: number;
	/** Clips with less loud audio than this are dropped as coughs and clicks. */
	shortestMs: number;
}

export const GATE_DEFAULTS: GateOptions = {
	threshold: 500,
	startMs: 100,
	pauseMs: 700,
	beforeMs: 300,
	longestMs: 15_000,
	shortestMs: 250
};

/** Speech started (`start` = its first sample, before-audio included), or a clip ended. */
export type GateEvent =
	| { kind: 'start'; start: number }
	| { kind: 'clip'; start: number; pcm: Int16Array };

const WINDOW = MODEL_RATE / 50;
const samples = (ms: number) => Math.round((ms * MODEL_RATE) / 1000);

function rms(pcm: Int16Array): number {
	let sum = 0;
	for (const s of pcm) sum += s * s;
	return Math.sqrt(sum / pcm.length);
}

export class SpeechGate {
	readonly #o: GateOptions;
	/** Samples seen so far: the speaker's clock. */
	#at = 0;
	/** Audio not yet a whole window. */
	#rest = new Int16Array(0);
	/** Recent windows while quiet, for the before-audio. */
	#before: Int16Array[] = [];
	/** Windows of the clip being cut, and its first sample. */
	#clip: Int16Array[] | undefined;
	#clipStart = 0;
	#voiced = 0;
	#quiet = 0;
	/** Loud audio in the clip being cut. */
	#loud = 0;

	constructor(options: Partial<GateOptions> = {}) {
		this.#o = { ...GATE_DEFAULTS, ...options };
	}

	/** Feeds audio in; returns what it set off. */
	push(pcm: Int16Array): GateEvent[] {
		const all = new Int16Array(this.#rest.length + pcm.length);
		all.set(this.#rest);
		all.set(pcm, this.#rest.length);
		const events: GateEvent[] = [];
		let i = 0;
		for (; i + WINDOW <= all.length; i += WINDOW) {
			this.#window(all.slice(i, i + WINDOW), events);
		}
		this.#rest = all.slice(i);
		return events;
	}

	/** Ends a clip in progress (the speaker left or the track closed). */
	flush(): GateEvent[] {
		const events: GateEvent[] = [];
		this.#end(events);
		return events;
	}

	#window(win: Int16Array, events: GateEvent[]): void {
		const loud = rms(win) >= this.#o.threshold;
		const start = this.#at;
		this.#at += win.length;
		if (this.#clip) {
			this.#clip.push(win);
			this.#quiet = loud ? 0 : this.#quiet + win.length;
			if (loud) this.#loud += win.length;
			const length = this.#clip.length * WINDOW;
			if (this.#quiet >= samples(this.#o.pauseMs) || length >= samples(this.#o.longestMs)) {
				this.#end(events);
			}
			return;
		}
		this.#voiced = loud ? this.#voiced + win.length : 0;
		this.#before.push(win);
		const keep = Math.ceil(samples(this.#o.beforeMs + this.#o.startMs) / WINDOW);
		if (this.#before.length > keep) this.#before.shift();
		if (this.#voiced >= samples(this.#o.startMs)) {
			this.#clip = this.#before;
			this.#clipStart = start + win.length - this.#before.length * WINDOW;
			this.#before = [];
			this.#quiet = 0;
			this.#loud = this.#voiced;
			this.#voiced = 0;
			events.push({ kind: 'start', start: this.#clipStart });
		}
	}

	#end(events: GateEvent[]): void {
		const clip = this.#clip;
		if (!clip) return;
		this.#clip = undefined;
		// The pause after the speech is left out, keeping a little of it.
		const trailing = Math.max(0, this.#quiet - samples(200));
		const length = clip.length * WINDOW - Math.min(trailing, clip.length * WINDOW);
		this.#quiet = 0;
		const pcm = new Int16Array(length);
		let at = 0;
		for (const win of clip) {
			if (at >= length) break;
			pcm.set(win.subarray(0, Math.min(win.length, length - at)), at);
			at += win.length;
		}
		if (this.#loud >= samples(this.#o.shortestMs)) {
			events.push({ kind: 'clip', start: this.#clipStart, pcm });
		} else {
			// A cough: the start already went out, so say it ended with nothing.
			events.push({ kind: 'clip', start: this.#clipStart, pcm: new Int16Array(0) });
		}
	}
}
