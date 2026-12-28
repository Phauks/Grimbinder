import { describe, expect, it } from 'vitest';
import { NO_AMBIENCE, loopOffset, parseAmbience } from './ambience.ts';
import { packSoundId } from './soundboard.ts';

describe('parseAmbience', () => {
	it("keeps a pack's music or none, and reads anything else as none", () => {
		const music = packSoundId('wildheart-fires', 'fire-crackle');
		expect(parseAmbience(music)).toBe(music);
		expect(parseAmbience(NO_AMBIENCE)).toBe(NO_AMBIENCE);
		expect(parseAmbience('night-loons')).toBe(NO_AMBIENCE);
		expect(parseAmbience(undefined)).toBe(NO_AMBIENCE);
	});
});

describe('where a looped recording is', () => {
	it('follows the wall clock, so devices joining later play the same point', () => {
		expect(loopOffset(130_000, 120)).toBe(10);
		expect(loopOffset(250_500, 120)).toBeCloseTo(10.5);
	});

	it('starts at the beginning when the length is unknown', () => {
		expect(loopOffset(130_000, 0)).toBe(0);
		expect(loopOffset(Number.NaN, 120)).toBe(0);
	});
});
