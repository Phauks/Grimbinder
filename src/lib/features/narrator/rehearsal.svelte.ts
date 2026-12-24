/**
 * Hears a game's lines while it is being designed (Trevor, 2026-12-23: pauses are set on the
 * night's lines, and any step can be played): the same voice and pauses as a real night, without
 * the time players get to act. One thing plays at a time.
 */
import type { NarratedStep } from '#lib/core/rules/night/narration.ts';
import type { Cadence } from '#lib/core/voice/narrator-voice.ts';
import { stopSound, unlockSound } from '#lib/features/sound/sound.ts';
import { fetchNightLines, nightReady } from './night-lines.ts';
import { Narrator } from './narrator.svelte.ts';
import { recordedVoice } from './recorded-voice.ts';
import { phoneVoice } from '#lib/ui/speech.ts';

export class Rehearsal {
	/** What is playing, or being fetched to play. */
	playing = $state<string>();
	#narrator: Narrator | undefined;

	readonly #onOwnVoice: () => void;

	/** `onOwnVoice`: the narrator's voice can't be had, so the device's reads, with no pauses. */
	constructor(onOwnVoice: () => void) {
		this.#onOwnVoice = onOwnVoice;
	}

	/** Plays these steps from a press, or stops them when they are playing. */
	async toggle(key: string, steps: readonly NarratedStep[], cadence: Cadence): Promise<void> {
		const again = this.playing === key;
		this.stop();
		if (again) return;
		stopSound();
		// From the press, so the device lets the page make a sound.
		unlockSound();
		const narrator = new Narrator(
			steps.map((step) => ({ ...step, seconds: 0 })),
			recordedVoice(cadence)
		);
		this.playing = key;
		this.#narrator = narrator;
		await fetchNightLines(steps);
		if (this.#narrator !== narrator) return;
		if (!nightReady(steps)) {
			this.#onOwnVoice();
			this.#narrator = new Narrator(narrator.steps, phoneVoice);
		}
		const reading = this.#narrator;
		await reading.start();
		if (this.#narrator === reading) this.stop();
	}

	stop(): void {
		this.#narrator?.stop();
		this.#narrator = undefined;
		this.playing = undefined;
	}
}
