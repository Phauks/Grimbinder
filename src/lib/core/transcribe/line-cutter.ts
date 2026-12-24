/**
 * A voice in the call cut into spoken lines on the device that hears it, for its captions: what
 * a browser's audio thread hears (any rate, -1 to 1), as the 16 kHz the model takes, through the
 * speech gate.
 */
import { MODEL_RATE } from './pcm.ts';
import { SpeechGate, type GateEvent } from './speech-gate.ts';

export class LineCutter {
	readonly #gate = new SpeechGate();
	/** Samples heard for each one of the model's; not a whole number at 44.1 kHz. */
	readonly #step: number;
	/** The model's sample being made: the mean of what was heard since the last. */
	#sum = 0;
	#summed = 0;
	/** How much of the next sample is still to come. */
	#left: number;

	constructor(rate: number) {
		this.#step = rate / MODEL_RATE;
		this.#left = this.#step;
	}

	/** The next stretch of sound, of any length; returns what it set off. */
	hear(sound: Float32Array): GateEvent[] {
		const pcm = new Int16Array(Math.ceil(sound.length / this.#step) + 1);
		let made = 0;
		for (const sample of sound) {
			this.#sum += sample;
			this.#summed++;
			this.#left--;
			if (this.#left > 0) continue;
			const mean = Math.round((this.#sum / this.#summed) * 32_767);
			pcm[made++] = Math.max(-32_768, Math.min(32_767, mean));
			this.#sum = 0;
			this.#summed = 0;
			this.#left += this.#step;
		}
		return this.#gate.push(pcm.slice(0, made));
	}

	/** Ends a line in progress: the voice stopped coming. */
	end(): GateEvent[] {
		return this.#gate.flush();
	}
}
