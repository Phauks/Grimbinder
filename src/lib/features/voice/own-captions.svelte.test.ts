import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { LINE_HEADER } from '#lib/core/transcribe/own-lines.ts';
import { OwnCaptions } from './own-captions.ts';

const PATH = '/api/transcribe/room/key';
let context: AudioContext;
let loud: GainNode;
let voice: MediaStream;
let own: OwnCaptions;
let said: boolean[];
/** What the room's Transcriber got: the line's number, and its sound's first bytes, if any. */
let got: { path: string; line: number; sound?: number[] }[];
let answer: () => Promise<Response>;

beforeEach(async () => {
	// The browser plays nothing before the page has had a press.
	await userEvent.click(document.body);
	context = new AudioContext({ sampleRate: 48_000 });
	loud = new GainNode(context, { gain: 0 });
	const tone = new OscillatorNode(context, { frequency: 220 });
	const out = context.createMediaStreamDestination();
	tone.connect(loud).connect(out);
	tone.start();
	await context.resume();
	voice = out.stream;
	said = [];
	got = [];
	answer = async () => new Response(null, { status: 204 });
	const real = window.fetch.bind(window);
	vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
		const path = String(input);
		if (!path.startsWith('/api/transcribe/')) return real(input, init);
		const line = Number(new Headers(init?.headers).get(LINE_HEADER));
		const body = init?.body as Uint8Array | undefined;
		got.push({ path, line, ...(body && { sound: [...body.subarray(0, 4)] }) });
		return answer();
	});
	own = new OwnCaptions((on) => said.push(on));
});
afterEach(async () => {
	own.to(undefined);
	vi.restoreAllMocks();
	await context.close();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Says something for `ms`, then pauses long enough to end the line. */
async function speak(ms = 500): Promise<void> {
	loud.gain.value = 0.3;
	await wait(ms);
	loud.gain.value = 0;
	await wait(900);
}
/** WebM's first bytes (an EBML header). */
const WEBM = [0x1a, 0x45, 0xdf, 0xa3];

describe('a device sending its own voice for captions', () => {
	it('offers it once in the call, and only when its owner lets their voice be captioned', async () => {
		own.joined();
		await wait(100);
		expect(said).toEqual([]);
		own.agreed(true);
		await expect.poll(() => said).toEqual([true]);
		own.agreed(true);
		// The room forgot it with its old session.
		own.joined();
		await expect.poll(() => said).toEqual([true, true]);
	});

	it('says when a line starts, then sends it as one small file', async () => {
		own.listen(voice);
		own.to(PATH);
		await wait(300);
		await speak();
		await expect.poll(() => got).toHaveLength(2);
		await speak();
		await expect.poll(() => got).toHaveLength(4);
		expect(got).toEqual([
			{ path: PATH, line: 1 },
			{ path: PATH, line: 1, sound: WEBM },
			{ path: PATH, line: 2 },
			{ path: PATH, line: 2, sound: WEBM }
		]);
		expect(said).toEqual([]);
	});

	it('finishes the line as the microphone goes off, and hears nothing after', async () => {
		own.listen(voice);
		own.to(PATH);
		await wait(300);
		loud.gain.value = 0.3;
		await expect.poll(() => got).toHaveLength(1);
		await wait(400);
		own.listen(undefined);
		await expect.poll(() => got).toHaveLength(2);
		expect(got[1]).toEqual({ path: PATH, line: 1, sound: WEBM });
		await wait(500);
		expect(got).toHaveLength(2);
	});

	it('sends nothing while the room gives it nowhere to', async () => {
		own.listen(voice);
		await speak();
		expect(got).toEqual([]);
	});

	it('hands it back to the server when lines do not arrive', async () => {
		answer = () => Promise.reject(new TypeError('offline'));
		own.listen(voice);
		own.to(PATH);
		await wait(300);
		for (let i = 0; i < 3; i++) await speak(400);
		await expect.poll(() => said).toEqual([false]);
		const before = got.length;
		await speak();
		expect(got).toHaveLength(before);
		// A start that never arrived has no sound to follow it.
		expect(got.every((line) => !line.sound)).toBe(true);
	});

	it('hands it back when the browser holds its sound back', async () => {
		vi.spyOn(AudioContext.prototype, 'resume').mockResolvedValue();
		const source = AudioContext.prototype.createMediaStreamSource;
		vi.spyOn(AudioContext.prototype, 'createMediaStreamSource').mockImplementation(function (
			this: AudioContext,
			stream
		) {
			void this.suspend();
			return source.call(this, stream);
		});
		own.listen(voice);
		own.to(PATH);
		await expect.poll(() => said, { timeout: 12_000 }).toEqual([false]);
	}, 15_000);

	// Last: from then on this device doesn't offer it again.
	it('hands it back where the audio thread cannot run it, and offers it no more', async () => {
		vi.spyOn(AudioWorklet.prototype, 'addModule').mockRejectedValue(new Error('refused'));
		own.listen(voice);
		own.to(PATH);
		await expect.poll(() => said).toEqual([false]);
		own.agreed(true);
		own.joined();
		await wait(200);
		expect(said).toEqual([false]);
	});
});
