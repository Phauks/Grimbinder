/**
 * Check microphone: a few seconds of how loud the microphone is, before or during the call, and
 * whether that is loud enough to be sent (Sensitivity). Noise removal is in it, so with Strong
 * typing leaves the level empty, as the others would hear it.
 */
import { VoiceGate } from '#lib/core/sync/voice-gate.ts';
import { MediaOpenError, openTrack, problemText, thisPlatform } from './call-media.ts';
import { callSettings } from './call-settings.svelte.ts';
import { VoiceCleaner } from './voice-cleaner.ts';

const CHECK_MS = 8000;
/** How much of the level is left a frame later, so a short sound stays readable. */
const FALLS = 0.95;

export class MicCheck {
	/** How loud it is now, from 0 to 1. */
	level = $state(0);
	/** Loud enough to be sent. */
	sent = $state(false);
	/** Where Automatic is now. */
	edge = $state(new VoiceGate({ level: 0, auto: true }).edge);
	checking = $state(false);
	/** Why the microphone couldn't be opened. */
	problem = $state<string>();
	#end: (() => void) | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#gone = false;

	async start(deviceId: string | undefined): Promise<void> {
		this.#end?.();
		this.problem = undefined;
		this.checking = true;
		let track: MediaStreamTrack;
		try {
			track = await openTrack('audio', deviceId);
		} catch (error) {
			this.checking = false;
			this.problem =
				error instanceof MediaOpenError
					? problemText(error.problem, ['audio'], thisPlatform())
					: 'The microphone could not be opened.';
			return;
		}
		const cleaner = new VoiceCleaner(() => {}, false);
		const context = new AudioContext();
		let frame = 0;
		this.#end = () => {
			cancelAnimationFrame(frame);
			clearTimeout(this.#timer);
			cleaner.stop();
			track.stop();
			void context.close();
			this.checking = this.sent = false;
			this.level = 0;
			this.#end = undefined;
		};
		const end = this.#end;
		// Created after the wait for the microphone, it may start suspended (autoplay rules).
		await context.resume().catch(() => {});
		const heard = await cleaner.clean(track);
		// The set-up closed meanwhile.
		if (this.#gone) end();
		if (this.#end !== end) return cleaner.stop();
		const analyser = context.createAnalyser();
		analyser.fftSize = 512;
		context.createMediaStreamSource(new MediaStream([heard])).connect(analyser);
		const samples = new Float32Array(analyser.fftSize);
		const gate = new VoiceGate({ ...callSettings.current.sensitivity });
		let before = performance.now();
		const measure = (now: number) => {
			analyser.getFloatTimeDomainData(samples);
			let sum = 0;
			for (const s of samples) sum += s * s;
			gate.setting = { ...callSettings.current.sensitivity };
			this.sent = gate.hear(sum / samples.length, Math.max(0, now - before) / 1000);
			before = now;
			this.level = Math.max(gate.level, this.level * FALLS);
			if (gate.setting.auto) this.edge = gate.edge;
			frame = requestAnimationFrame(measure);
		};
		frame = requestAnimationFrame(measure);
		this.keep();
	}

	/** Goes on for a few seconds more, while the person sets what it shows. */
	keep(): void {
		if (!this.#end) return;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.#end?.(), CHECK_MS);
	}

	/** Out of the set-up. */
	stop(): void {
		this.#gone = true;
		this.#end?.();
	}
}
