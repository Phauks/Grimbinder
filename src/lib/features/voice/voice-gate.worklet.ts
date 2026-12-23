/**
 * Microphone sensitivity on the audio thread (core/sync/voice-gate.ts), where it keeps time while
 * the page is hidden or busy. Told what the person set through its port.
 */
import { GatedVoice, type GateSetting } from '#lib/core/sync/voice-gate.ts';

// The audio thread's own names, which TypeScript's DOM library leaves out.
declare const sampleRate: number;
declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };
declare function registerProcessor(name: string, processor: unknown): void;

registerProcessor(
	'voice-gate',
	class extends AudioWorkletProcessor {
		readonly #voice: GatedVoice;

		constructor({ processorOptions }: { processorOptions: GateSetting }) {
			super();
			this.#voice = new GatedVoice(sampleRate, processorOptions);
			this.port.onmessage = ({ data }: MessageEvent<GateSetting>) => {
				this.#voice.gate.setting = data;
			};
		}

		process(inputs: Float32Array[][], [[sent]]: Float32Array[][]): boolean {
			const heard = inputs[0]?.[0];
			// Nothing comes in while the microphone is being opened.
			if (heard) this.#voice.pass(heard, sent);
			return true;
		}
	}
);
