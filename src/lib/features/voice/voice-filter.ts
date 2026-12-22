/**
 * The speech model behind Strong noise removal (voice-cleaner.ts): GTCRN, about 200 KB, running
 * in an AudioWorklet on this device. Loaded only once someone picks Strong.
 *
 * Picked by measuring (2026-12-22, typing, a vacuum, a fan, people talking, eating, doors, a
 * copier and announcements mixed 5 dB under speech): it cut the noise in the pauses by 29 dB on
 * average and left speech the clearest (STOI 0.92), against 23 dB and 0.89 for RNNoise and 4 dB
 * and 0.84 for Chrome's own.
 */
import { GtcrnWorkletNode, loadGtcrn } from '@sapphi-red/web-noise-suppressor';
import workletUrl from '@sapphi-red/web-noise-suppressor/gtcrnWorklet.js?url';
import wasmUrl from '@sapphi-red/web-noise-suppressor/gtcrn.wasm?url';

/** The model hears 48,000 samples a second, as calls send. */
export const FILTER_RATE = 48_000;
/** How much sound the trial cleans. */
const TRIAL_SECONDS = 2;
/**
 * How many times faster than real time the model must run. It cleans 16 ms at once inside one
 * turn of the audio thread, so this leaves it a quarter of the time; a phone also has the call's
 * cameras to draw.
 */
const TRIAL_SPEED = 4;
/**
 * The model starts inside the audio thread and never says when: how long to give it, in turn. A
 * device that was only busy gets another go the same way.
 */
const START_MS = [100, 400, 1200];

let binary: Promise<ArrayBuffer> | undefined;

/** The model's file, fetched once, and again after a failure. */
function model(): Promise<ArrayBuffer> {
	binary ??= loadGtcrn({ url: wasmUrl }).catch((error: unknown) => {
		binary = undefined;
		throw error;
	});
	return binary;
}

/** A node in `context` that lets only speech through, one channel wide. */
export async function speechFilter(context: BaseAudioContext): Promise<GtcrnWorkletNode> {
	const [wasmBinary] = await Promise.all([model(), context.audioWorklet.addModule(workletUrl)]);
	return new GtcrnWorkletNode(context as AudioContext, { maxChannels: 1, wasmBinary });
}

/** Whether this device runs the model, and fast enough: tried on a moment of noise. */
export async function runsHere(): Promise<boolean> {
	for (const wait of START_MS) {
		const length = TRIAL_SECONDS * FILTER_RATE;
		const context = new OfflineAudioContext(1, length, FILTER_RATE);
		const noise = context.createBuffer(1, length, FILTER_RATE);
		noise.getChannelData(0).forEach((_, i, samples) => (samples[i] = Math.random() * 0.2 - 0.1));
		const source = new AudioBufferSourceNode(context, { buffer: noise });
		const filter = await speechFilter(context);
		source.connect(filter).connect(context.destination);
		source.start();
		await new Promise((resolve) => setTimeout(resolve, wait));
		const from = performance.now();
		const cleaned = await context.startRendering();
		const seconds = (performance.now() - from) / 1000;
		filter.destroy();
		// All zero: the model hadn't started, so nothing was measured.
		const started = cleaned.getChannelData(0).some((sample) => sample !== 0);
		if (started && TRIAL_SECONDS / seconds >= TRIAL_SPEED) return true;
	}
	return false;
}
