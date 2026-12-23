import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { NarratedStep } from '#lib/core/rules/night/narration.ts';
import { CADENCE } from '#lib/core/voice/narrator-voice.ts';
import { RUNTIME_CACHE } from '#lib/features/offline/cache-rules.ts';
import { audio } from '#lib/features/sound/sound.ts';
import { fetchNightLines, nightReady } from './night-lines.ts';
import { recordedVoice } from './recorded-voice.ts';

/** `seconds` of a quiet tone, as a WAV file. */
function tone(seconds: number): ArrayBuffer {
	const rate = 8000;
	const samples = Math.round(seconds * rate);
	const file = new DataView(new ArrayBuffer(44 + samples * 2));
	const word = (at: number, text: string) =>
		[...text].forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
	word(0, 'RIFF');
	file.setUint32(4, 36 + samples * 2, true);
	word(8, 'WAVEfmt ');
	file.setUint32(16, 16, true);
	file.setUint16(20, 1, true);
	file.setUint16(22, 1, true);
	file.setUint32(24, rate, true);
	file.setUint32(28, rate * 2, true);
	file.setUint16(32, 2, true);
	file.setUint16(34, 16, true);
	word(36, 'data');
	file.setUint32(40, samples * 2, true);
	for (let i = 0; i < samples; i++) file.setInt16(44 + i * 2, Math.sin(i / 3) * 500, true);
	return file.buffer;
}

const step = (...wake: string[]): NarratedStep => ({ id: 'a', wake, seconds: 0, sleep: [] });

const voice = recordedVoice();
const asked: string[] = [];
let answer: (text: string) => Response;

beforeEach(async () => {
	asked.length = 0;
	answer = () => new Response(tone(0.1));
	await caches.delete(RUNTIME_CACHE);
	vi.stubGlobal('fetch', async (_: unknown, init: RequestInit) => {
		const { voice, text } = JSON.parse(init.body as string) as { voice: string; text: string };
		expect(voice).toBe('bella');
		asked.push(text);
		return answer(text);
	});
});
afterEach(() => vi.unstubAllGlobals());

it('asks for each phrase once, keeps it on the device, and says when the night is ready', async () => {
	const night = [step('Seer, open your eyes.'), step('Witch, open your eyes.')];
	expect(nightReady(night)).toBe(false);
	await Promise.all([fetchNightLines(night), fetchNightLines(night)]);
	expect(asked.toSorted()).toEqual(['Seer,', 'Witch,', 'open your eyes.']);
	expect(nightReady(night)).toBe(true);
	expect(await (await caches.open(RUNTIME_CACHE)).keys()).toHaveLength(3);
	// Its words are not in the name it is kept under.
	const names = (await (await caches.open(RUNTIME_CACHE)).keys()).map((request) => request.url);
	for (const name of names) expect(name).toMatch(/\/api\/narrator-voice\/bella\/[0-9a-f]{64}$/);
});

it('is not ready when a phrase can’t be had, and asks for no more', async () => {
	answer = () => new Response('Not made', { status: 503 });
	const night = [step(...'abcdefghijkl'.split('').map((letter) => `Player ${letter}.`))];
	await fetchNightLines(night);
	expect(nightReady(night)).toBe(false);
	expect(asked.length).toBeLessThanOrEqual(4);
	expect(await (await caches.open(RUNTIME_CACHE)).keys()).toHaveLength(0);
});

it('reads a line with its pauses, holds it part-way and stops when skipped', async () => {
	await userEvent.click(document.body);
	const context = audio()!;
	await context.resume();
	await fetchNightLines([step('Bandit, choose.')]);
	const line = 'Bandit, choose.';
	const length = 0.2 + CADENCE.comma + CADENCE.line;

	const from = context.currentTime;
	let over = false;
	const reading = voice.speak(line, new AbortController().signal).then(() => (over = true));
	await vi.waitFor(() => expect(context.currentTime - from).toBeGreaterThan(0.3));
	voice.hold(true);
	const held = context.currentTime - from;
	await new Promise((wait) => setTimeout(wait, length * 1000));
	expect(over).toBe(false);
	voice.hold(false);
	const resumed = context.currentTime;
	await reading;
	expect(context.currentTime - resumed).toBeGreaterThan(length - held - 0.1);
	expect(context.currentTime - resumed).toBeLessThan(length - held + 1);

	const skip = new AbortController();
	const skipped = voice.speak(line, skip.signal);
	const at = context.currentTime;
	skip.abort();
	await skipped;
	expect(context.currentTime - at).toBeLessThan(0.5);
}, 20_000);
