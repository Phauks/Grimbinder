/**
 * Hears one voice of the call on the audio thread and cuts it into lines for captions
 * (core/transcribe/line-cutter.ts), so nothing reaches the page but when a line starts and its
 * sound once it ends, and it keeps time while the page is hidden or busy.
 */
import { LineCutter } from '#lib/core/transcribe/line-cutter.ts';
import type { GateEvent } from '#lib/core/transcribe/speech-gate.ts';

// The audio thread's own names, which TypeScript's DOM library leaves out.
declare const sampleRate: number;
declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };
declare function registerProcessor(name: string, processor: unknown): void;

registerProcessor(
	'captions-listen',
	class extends AudioWorkletProcessor {
		readonly #cutter = new LineCutter(sampleRate);
		#ended = false;

		constructor() {
			super();
			// The page stops listening: what was being said is still a line.
			this.port.onmessage = () => {
				this.#say(this.#cutter.end());
				this.#ended = true;
			};
		}

		process([[heard]]: Float32Array[][]): boolean {
			if (heard && !this.#ended) this.#say(this.#cutter.hear(heard));
			return !this.#ended;
		}

		#say(events: GateEvent[]): void {
			// A cough's clip is empty; it is sent too, as the page heard that line start.
			for (const event of events)
				this.port.postMessage(event, event.kind === 'clip' ? [event.pcm.buffer] : []);
		}
	}
);
