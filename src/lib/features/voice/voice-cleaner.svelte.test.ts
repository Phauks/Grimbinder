import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { callSettings } from './call-settings.svelte.ts';
import { browserCleans, strongHere, VoiceCleaner } from './voice-cleaner.ts';

let context: AudioContext | undefined;
let cleaner: VoiceCleaner | undefined;

/** A microphone that hears nothing but a fan: steady noise. */
async function noisyRoom(): Promise<MediaStreamTrack> {
	// The browser plays nothing before the page has had a tap.
	await userEvent.click(document.body);
	context = new AudioContext({ sampleRate: 48_000 });
	const noise = context.createBuffer(1, 48_000, 48_000);
	noise.getChannelData(0).forEach((_, i, samples) => (samples[i] = Math.random() * 0.2 - 0.1));
	const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
	const out = context.createMediaStreamDestination();
	source.connect(out);
	source.start();
	await context.resume();
	return out.stream.getAudioTracks()[0];
}

/** How loud `track` is over half a second, once `after` has passed. */
async function loudness(track: MediaStreamTrack, after = 0): Promise<number> {
	const analyser = context!.createAnalyser();
	analyser.fftSize = 32_768;
	context!.createMediaStreamSource(new MediaStream([track])).connect(analyser);
	await new Promise((resolve) => setTimeout(resolve, after + 800));
	const samples = new Float32Array(24_000);
	analyser.getFloatTimeDomainData(samples);
	return Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
}

afterEach(async () => {
	vi.restoreAllMocks();
	cleaner?.stop();
	await context?.close();
	context = undefined;
	callSettings.update({
		noise: 'standard',
		talk: 'open',
		sensitivity: { level: 0, auto: false }
	});
});

describe('noise removal', () => {
	it('sends the microphone as it is unless Strong is picked, which the browser then leaves alone', async () => {
		const mic = await noisyRoom();
		cleaner = new VoiceCleaner();
		expect(await cleaner.clean(mic)).toBe(mic);
		expect(await browserCleans()).toBe(true);
		callSettings.update({ noise: 'off' });
		expect(await cleaner.clean(mic)).toBe(mic);
		expect(await browserCleans()).toBe(false);
	});

	it('Strong takes a noisy room out of the voice that is sent', async () => {
		callSettings.update({ noise: 'strong' });
		expect(await strongHere()).toBe(true);
		expect(await browserCleans()).toBe(false);
		const mic = await noisyRoom();
		cleaner = new VoiceCleaner();
		const voice = await cleaner.clean(mic);
		expect(voice).not.toBe(mic);
		// The same microphone keeps the same voice, so joining again costs nothing.
		expect(await cleaner.clean(mic)).toBe(voice);
		const [before, after] = await Promise.all([loudness(mic, 700), loudness(voice, 700)]);
		expect(before).toBeGreaterThan(0.03);
		expect(after).toBeLessThan(before / 5);
		cleaner.stop();
		expect(voice.readyState).toBe('ended');
		expect(mic.readyState).toBe('live');
	});

	it('sends the microphone itself while the browser holds sound back', async () => {
		callSettings.update({ noise: 'strong' });
		const mic = await noisyRoom();
		vi.spyOn(AudioContext.prototype, 'state', 'get').mockReturnValue('suspended');
		cleaner = new VoiceCleaner();
		expect(await cleaner.clean(mic)).toBe(mic);
		vi.restoreAllMocks();
		const voice = await cleaner.clean(mic);
		expect(voice).not.toBe(mic);
	});

	it('sends the microphone itself when the model breaks', async () => {
		callSettings.update({ noise: 'strong' });
		const mic = await noisyRoom();
		vi.spyOn(AudioContext.prototype, 'createMediaStreamSource').mockImplementation(() => {
			throw new DOMException('different sample-rate', 'NotSupportedError');
		});
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		cleaner = new VoiceCleaner();
		expect(await cleaner.clean(mic)).toBe(mic);
	});
});

describe('microphone sensitivity', () => {
	it('sends silence while it is too quiet, the voice once it is loud enough, and follows the slider', async () => {
		// The fan is at about 0.54 on the level bar.
		callSettings.update({ sensitivity: { level: 0.8, auto: false } });
		const mic = await noisyRoom();
		cleaner = new VoiceCleaner();
		const voice = await cleaner.clean(mic);
		expect(voice).not.toBe(mic);
		expect(await loudness(voice)).toBe(0);
		callSettings.update({ sensitivity: { level: 0.3, auto: false } });
		// Turned down while it runs: the same voice, now let through.
		expect(await cleaner.clean(mic)).toBe(voice);
		expect(await loudness(voice)).toBeGreaterThan(0.03);
	});

	it('leaves the microphone alone at nothing set, and with Push to talk', async () => {
		const mic = await noisyRoom();
		cleaner = new VoiceCleaner();
		expect(await cleaner.clean(mic)).toBe(mic);
		callSettings.update({ sensitivity: { level: 0.8, auto: true }, talk: 'push' });
		expect(await cleaner.clean(mic)).toBe(mic);
	});

	it('works on what Strong noise removal leaves', async () => {
		callSettings.update({ noise: 'strong', sensitivity: { level: 0.4, auto: false } });
		const mic = await noisyRoom();
		cleaner = new VoiceCleaner();
		expect(await loudness(await cleaner.clean(mic), 700)).toBe(0);
	});
});
