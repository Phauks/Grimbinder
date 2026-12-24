import { describe, expect, it } from 'vitest';
import { scenePicture } from './clock-look.ts';

describe('scenePicture', () => {
	const scene = { none: 'none', third: 'third', twoThirds: 'twoThirds', enough: 'enough' };
	const shown = (needed: number | undefined, most: number, of: typeof scene | object = scene) =>
		Array.from({ length: most + 1 }, (_, votes) => scenePicture(of, { votes, needed }));

	it('goes from no votes to enough, a third of the way at a time', () => {
		expect(shown(3, 4)).toEqual(['none', 'third', 'twoThirds', 'enough', 'enough']);
		expect(shown(6, 6)).toEqual([
			'none',
			'none',
			'third',
			'third',
			'twoThirds',
			'twoThirds',
			'enough'
		]);
		expect(shown(1, 1)).toEqual(['none', 'enough']);
	});

	it('shows no votes when hands that count against take the tally below none', () => {
		expect(scenePicture(scene, { votes: -1, needed: 3 })).toBe('none');
		expect(scenePicture(scene, { votes: -1, needed: undefined })).toBe('none');
	});

	it('shows the stage before one that has no picture', () => {
		expect(shown(3, 3, { none: 'none', enough: 'enough' })).toEqual([
			'none',
			'none',
			'none',
			'enough'
		]);
		expect(shown(3, 0, {})).toEqual([undefined]);
	});

	it('never says enough in a vote that is only counted', () => {
		expect(shown(undefined, 5).at(-1)).toBe('twoThirds');
	});
});
