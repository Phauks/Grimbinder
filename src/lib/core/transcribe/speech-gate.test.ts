import { describe, expect, it } from 'vitest';
import { SpeechGate, type GateEvent } from './speech-gate.ts';

const RATE = 16_000;
const ms = (n: number) => (n * RATE) / 1000;

function tone(lengthMs: number, amplitude = 8000): Int16Array {
	return Int16Array.from({ length: ms(lengthMs) }, (_, i) =>
		Math.round(amplitude * Math.sin((2 * Math.PI * 200 * i) / RATE))
	);
}
const silence = (lengthMs: number) => new Int16Array(ms(lengthMs));

function feed(gate: SpeechGate, ...parts: Int16Array[]): GateEvent[] {
	return parts.flatMap((part) => gate.push(part));
}

describe('the speech gate', () => {
	it('lets nothing through from silence', () => {
		expect(feed(new SpeechGate(), silence(5000))).toEqual([]);
	});

	it('cuts one clip out of speech between pauses', () => {
		const events = feed(new SpeechGate(), silence(1000), tone(1500), silence(1500));
		expect(events.map((e) => e.kind)).toEqual(['start', 'clip']);
		const clip = events[1] as Extract<GateEvent, { kind: 'clip' }>;
		// Starts a little before the speech and ends a little after it.
		expect(clip.start).toBeGreaterThanOrEqual(ms(1000 - 300));
		expect(clip.start).toBeLessThanOrEqual(ms(1000));
		expect(clip.pcm.length).toBeGreaterThanOrEqual(ms(1500));
		expect(clip.pcm.length).toBeLessThan(ms(1500 + 300 + 300));
	});

	it('keeps short pauses inside one clip', () => {
		const events = feed(new SpeechGate(), tone(800), silence(300), tone(800), silence(1500));
		expect(events.map((e) => e.kind)).toEqual(['start', 'clip']);
	});

	it('splits at a long pause', () => {
		const events = feed(new SpeechGate(), tone(800), silence(1200), tone(800), silence(1200));
		expect(events.map((e) => e.kind)).toEqual(['start', 'clip', 'start', 'clip']);
	});

	it('cuts a long speech into clips', () => {
		const events = feed(new SpeechGate({ longestMs: 2000 }), tone(5000), silence(1500));
		expect(events.filter((e) => e.kind === 'clip').length).toBeGreaterThanOrEqual(2);
	});

	it('ends a click with an empty clip', () => {
		const events = feed(new SpeechGate(), silence(500), tone(150), silence(1500));
		expect(events.map((e) => e.kind)).toEqual(['start', 'clip']);
		expect((events[1] as Extract<GateEvent, { kind: 'clip' }>).pcm.length).toBe(0);
	});

	it('ignores quiet noise', () => {
		expect(feed(new SpeechGate(), tone(3000, 200))).toEqual([]);
	});

	it('finishes a clip in progress when flushed', () => {
		const gate = new SpeechGate();
		feed(gate, tone(1000));
		expect(gate.flush().map((e) => e.kind)).toEqual(['clip']);
		expect(gate.flush()).toEqual([]);
	});

	it('works whatever size the pieces come in', () => {
		const gate = new SpeechGate();
		const all = [...silence(500), ...tone(1000), ...silence(1500)];
		const events: GateEvent[] = [];
		for (let i = 0; i < all.length; i += 137) {
			events.push(...gate.push(Int16Array.from(all.slice(i, i + 137))));
		}
		expect(events.map((e) => e.kind)).toEqual(['start', 'clip']);
	});
});
