import { describe, expect, it } from 'vitest';
import { allowedBytes, LineCutter, MAX_LINE_BYTES } from './own-lines.ts';
import type { GateEvent } from './speech-gate.ts';

/** `ms` of a 48 kHz tone as loud as talking, or of silence. */
const sound = (ms: number, loud: boolean) =>
	Float32Array.from({ length: ms * 48 }, (_, i) => (loud ? 0.2 * Math.sin(i / 20) : 0));

/** Everything `cutter` says to `parts`, heard 128 samples at a time as an audio thread does. */
function hear(cutter: LineCutter, ...parts: Float32Array[]): GateEvent[] {
	const events: GateEvent[] = [];
	for (const part of parts)
		for (let at = 0; at < part.length; at += 128)
			events.push(...cutter.hear(part.subarray(at, at + 128)));
	return events;
}

describe('a device cutting its own voice into lines', () => {
	it('gives each line a start and its sound at the rate the models hear', () => {
		const cutter = new LineCutter();
		const events = hear(cutter, sound(500, false), sound(1000, true), sound(1000, false));
		expect(events.map((e) => e.kind)).toEqual(['start', 'clip']);
		const clip = events[1] as Extract<GateEvent, { kind: 'clip' }>;
		// A second of talking, 0.3 s before it and 0.2 s after, at 16 kHz.
		expect(clip.pcm.length / 16_000).toBeCloseTo(1.5, 1);
		expect(Math.max(...clip.pcm)).toBeGreaterThan(6000);
		expect(Math.max(...clip.pcm)).toBeLessThan(6600);
	});

	it('finishes the line being said when the microphone goes off', () => {
		const cutter = new LineCutter();
		hear(cutter, sound(800, true));
		expect(cutter.end().map((e) => e.kind)).toEqual(['clip']);
		expect(cutter.end()).toEqual([]);
	});

	it('never clips a shout into its opposite', () => {
		const cutter = new LineCutter();
		hear(cutter, new Float32Array(48 * 500).fill(1.5));
		const [clip] = cutter.end() as Extract<GateEvent, { kind: 'clip' }>[];
		expect(Math.min(...clip.pcm)).toBeGreaterThan(0);
	});
});

it('lets a device send talking without a pause for hours, and not much more', () => {
	const hour = 3600;
	expect(allowedBytes(0)).toBe(MAX_LINE_BYTES);
	expect(allowedBytes(hour * 1000)).toBeGreaterThan(hour * 3000 * 1.5);
	expect(allowedBytes(hour * 1000)).toBeLessThan(hour * 3000 * 3);
});
