/**
 * A device cutting its own voice into lines for captions, and what the room's Transcriber takes
 * of them (worker/transcribe/room-transcriber.ts): the same speech gate as the server's own way,
 * so a line starts and ends in the same places.
 */
import { VOICE_RATE } from '../sync/voice-gate.ts';
import { MODEL_RATE } from './pcm.ts';
import { SpeechGate, type GateEvent } from './speech-gate.ts';

/** Which line a request is about: its number, one more for each line this device starts. */
export const LINE_HEADER = 'X-Line';

/**
 * The most one line may be: the longest the gate cuts (15 s) is about 45 KB at 24 kbit/s, and
 * Opus goes over that at times.
 */
export const MAX_LINE_BYTES = 100_000;
/** Twice what talking without a pause takes, in bytes a second. */
const BYTES_A_SECOND = 6_000;

/** The most a device may have sent `ms` after its first line: the models cost by the minute. */
export function allowedBytes(ms: number): number {
	return MAX_LINE_BYTES + Math.max(0, ms / 1000) * BYTES_A_SECOND;
}

/** Samples of the call's voice in one of the model's. */
const STEP = VOICE_RATE / MODEL_RATE;

/** Cuts the voice a device sends in its call, as its audio thread hears it (48 kHz, -1 to 1). */
export class LineCutter {
	readonly #gate = new SpeechGate();
	/** The model's sample being made: the mean of `STEP` of the voice's. */
	#sum = 0;
	#summed = 0;

	/** The next stretch of sound, of any length; returns what it set off. */
	hear(sound: Float32Array): GateEvent[] {
		const pcm = new Int16Array(Math.floor((this.#summed + sound.length) / STEP));
		let made = 0;
		for (const sample of sound) {
			this.#sum += sample;
			if (++this.#summed < STEP) continue;
			const mean = Math.round((this.#sum / STEP) * 32_767);
			pcm[made++] = Math.max(-32_768, Math.min(32_767, mean));
			this.#sum = 0;
			this.#summed = 0;
		}
		return this.#gate.push(pcm);
	}

	/** Ends a line in progress: the microphone went off. */
	end(): GateEvent[] {
		return this.#gate.flush();
	}
}
