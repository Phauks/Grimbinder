import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	AMBIENCE_MIXES,
	DEFAULT_AMBIENCE,
	ambienceMix,
	ambienceOptions,
	ambienceUrl,
	loopOffset,
	parseAmbience
} from './ambience.ts';
import { packSoundId } from './soundboard.ts';

describe('the recordings', () => {
	it('are all in static/sounds/ambience, with nothing unused there', () => {
		expect(new Set(readdirSync('static/sounds/ambience'))).toEqual(
			new Set(AMBIENCE_MIXES.map((mix) => `${mix.id}.mp3`))
		);
	});

	it('each have their own id, name and a page to credit', () => {
		expect(new Set(AMBIENCE_MIXES.map((mix) => mix.id)).size).toBe(AMBIENCE_MIXES.length);
		expect(new Set(AMBIENCE_MIXES.map((mix) => mix.name)).size).toBe(AMBIENCE_MIXES.length);
		for (const mix of AMBIENCE_MIXES) expect(mix.page).toMatch(/^https:\/\//);
	});

	it('have a URL under the ambience path', () => {
		expect(ambienceUrl(ambienceMix('night-meadow')!)).toBe('/sounds/ambience/night-meadow.mp3');
	});
});

describe('ambienceOptions', () => {
	it('offers each default in its own scene', () => {
		for (const scene of ['night', 'day'] as const) {
			expect(ambienceOptions(scene).map((mix) => mix.id)).toEqual([DEFAULT_AMBIENCE[scene]]);
		}
	});
});

describe('parseAmbience', () => {
	it("keeps a recording the scene offers or a pack's music, and defaults anything else", () => {
		expect(parseAmbience('night', 'night-meadow')).toBe('night-meadow');
		expect(parseAmbience('night', 'day-forest')).toBe(DEFAULT_AMBIENCE.night);
		expect(parseAmbience('day', 'night-loons')).toBe(DEFAULT_AMBIENCE.day);
		expect(parseAmbience('day', undefined)).toBe(DEFAULT_AMBIENCE.day);
		const music = packSoundId('wildheart-fires', 'fire-crackle');
		expect(parseAmbience('night', music)).toBe(music);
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
