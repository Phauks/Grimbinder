/**
 * Hears this device's own voice on the audio thread and cuts it into lines for captions
 * (core/transcribe/own-lines.ts), so nothing reaches the page but a line's start and its sound,
 * and it keeps time while the page is hidden or busy.
 */
import { LineCutter } from '#lib/core/transcribe/own-lines.ts';
import type { GateEvent } from '#lib/core/transcribe/speech-gate.ts';

/** What the page hears: a line, that sound is still coming in, or that this has ended. */
export type OwnVoiceMessage = GateEvent | { kind: 'hearing' } | { kind: 'ended' };

// The audio thread's own names, which TypeScript's DOM library leaves out.
declare const sampleRate: number;
declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };
declare function registerProcessor(name: string, processor: unknown): void;

registerProcessor(
	'own-captions',
	class extends AudioWorkletProcessor {
		readonly #cutter = new LineCutter();
		#heard = 0;
		#ended = false;

		constructor() {
			super();
			this.port.onmessage = () => {
				this.#say(this.#cutter.end());
				this.#ended = true;
				this.port.postMessage({ kind: 'ended' } satisfies OwnVoiceMessage);
			};
		}

		process([[heard]]: Float32Array[][]): boolean {
			// Nothing comes in while the microphone is being opened.
			if (this.#ended || !heard) return !this.#ended;
			this.#say(this.#cutter.hear(heard));
			this.#heard += heard.length;
			if (this.#heard >= sampleRate) {
				this.#heard = 0;
				this.port.postMessage({ kind: 'hearing' } satisfies OwnVoiceMessage);
			}
			return true;
		}

		#say(events: GateEvent[]): void {
			for (const event of events)
				this.port.postMessage(event, event.kind === 'clip' ? [event.pcm.buffer] : []);
		}
	}
);
