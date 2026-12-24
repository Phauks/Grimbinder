import { describe, expect, it } from 'vitest';
import { LineCutter } from './line-cutter.ts';
import type { GateEvent } from './speech-gate.ts';

/** `seconds` of a 200 Hz tone, or of silence, as an audio thread hands it over. */
function sound(rate: number, seconds: number, loud = 0.3): Float32Array[] {
	const all = Float32Array.from(
		{ length: Math.round(rate * seconds) },
		(_, i) => loud * Math.sin((2 * Math.PI * 200 * i) / rate)
	);
	const blocks: Float32Array[] = [];
	for (let i = 0; i < all.length; i += 128) blocks.push(all.subarray(i, i + 128));
	return blocks;
}

const clips = (events: GateEvent[]) =>
	events.flatMap((event) => (event.kind === 'clip' ? [event.pcm] : []));

describe('a voice cut into lines', () => {
	// A browser gives its sound card's own rate, and 44.1 kHz isn't a whole number of 16 kHz.
	it.each([48_000, 44_100, 16_000])('is the same length of speech at %i Hz', (rate) => {
		const cutter = new LineCutter(rate);
		const heard = [...sound(rate, 0.5, 0), ...sound(rate, 2), ...sound(rate, 1, 0)];
		const [line, ...more] = clips(heard.flatMap((block) => cutter.hear(block)));
		expect(more).toEqual([]);
		// Two seconds, with 0.3 s kept from before and 0.2 s after.
		expect(line!.length / 16_000).toBeGreaterThan(2.4);
		expect(line!.length / 16_000).toBeLessThan(2.6);
	});

	it('ends where the voice stops coming', () => {
		const cutter = new LineCutter(48_000);
		expect(clips(sound(48_000, 1).flatMap((block) => cutter.hear(block)))).toEqual([]);
		expect(clips(cutter.end())[0]!.length / 16_000).toBeCloseTo(1, 1);
	});
});
