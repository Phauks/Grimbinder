import { describe, expect, it } from 'vitest';
import { GatedVoice, holdsBack, levelOf, VoiceGate, type GateSetting } from './voice-gate.ts';

const RATE = 48_000;
const BLOCK = 128;

/** Hears `seconds` of sound this loud; whether the gate ends open. */
function hear(gate: VoiceGate, loudness: number, seconds: number): boolean {
	let open = false;
	for (let t = 0; t < seconds; t += 0.01) open = gate.hear(loudness ** 2, 0.01);
	return open;
}

/** A tone this loud. */
const tone = (loudness: number, seconds: number) =>
	Float32Array.from(
		{ length: Math.round((seconds * RATE) / BLOCK) * BLOCK },
		(_, i) => loudness * Math.SQRT2 * Math.sin((2 * Math.PI * 200 * i) / RATE)
	);
function send(voice: GatedVoice, sound: Float32Array): Float32Array {
	const sent = new Float32Array(sound.length);
	for (let i = 0; i < sound.length; i += BLOCK)
		voice.pass(sound.subarray(i, i + BLOCK), sent.subarray(i, i + BLOCK));
	return sent;
}
const loudness = (sound: Float32Array) =>
	Math.sqrt(sound.reduce((sum, s) => sum + s * s, 0) / sound.length);

const TYPING = 0.008;
const TALKING = 0.08;
const byHand = (level: number): GateSetting => ({ level, auto: false });
const AUTO: GateSetting = { level: 0, auto: true };

describe('microphone sensitivity', () => {
	it('sends everything until it is set', () => {
		expect(holdsBack(byHand(0))).toBe(false);
		expect(holdsBack(byHand(0.1))).toBe(true);
		expect(holdsBack(AUTO)).toBe(true);
		expect(hear(new VoiceGate(byHand(0)), 0, 1)).toBe(true);
	});

	it('sends talking and not typing, and keeps the gaps between words', () => {
		const gate = new VoiceGate(byHand(0.4));
		expect(levelOf(TYPING)).toBeLessThan(0.4);
		expect(levelOf(TALKING)).toBeGreaterThan(0.4);
		expect(hear(gate, TYPING, 1)).toBe(false);
		expect(hear(gate, TALKING, 0.2)).toBe(true);
		expect(hear(gate, 0, 0.25)).toBe(true);
		expect(hear(gate, 0, 0.3)).toBe(false);
	});

	it('Automatic learns a fan, and still hears someone talking over it', () => {
		const gate = new VoiceGate(AUTO);
		hear(gate, 0.001, 1);
		// The fan starts: sent at first, then left out.
		hear(gate, 0.012, 12);
		expect(hear(gate, 0.012, 1)).toBe(false);
		// A minute of sentences, with the breaths between them.
		for (let i = 0; i < 20; i++) {
			expect(hear(gate, TALKING, 2.5)).toBe(true);
			hear(gate, 0.012, 0.5);
		}
	});

	it('Automatic never needs more than a normal voice, however loud the place', () => {
		const gate = new VoiceGate(AUTO);
		hear(gate, 0.3, 60);
		expect(gate.edge).toBeLessThan(levelOf(TALKING));
	});

	it('sends the start of the word that opens it, and silence while closed', () => {
		const voice = new GatedVoice(RATE, byHand(0.4));
		expect(loudness(send(voice, tone(TYPING, 1)))).toBe(0);
		const word = send(voice, tone(TALKING, 0.5));
		// 20 ms behind, and as loud as it was said from the start of the word on.
		expect(loudness(word.subarray(RATE * 0.025, RATE * 0.045))).toBeCloseTo(TALKING, 2);
		expect(loudness(word.subarray(RATE * 0.1))).toBeCloseTo(TALKING, 2);
	});
});
