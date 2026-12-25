import { describe, expect, it } from 'vitest';
import { readSoundPack } from './sound-pack.ts';
import { parseSoundTags, skipsSound } from './sound-tags.ts';

const pack = (tags: unknown) => ({
	kind: 'sound-pack',
	format: 1,
	id: 'harbour',
	name: 'Harbour',
	sounds: [{ id: 'horn', name: 'Horn', audio: 'data:audio/ogg;base64,AAAA', tags }]
});
const tagsOf = (tags: unknown) => {
	const read = readSoundPack(pack(tags), 100);
	return read.ok ? read.pack.sounds[0].tags : read.problem;
};

describe('sound tags', () => {
	it('keeps the tags it knows, each once and in one order', () => {
		expect(parseSoundTags(['screams', 'heartbeat', 'screams', 'whalesong'])).toEqual([
			'heartbeat',
			'screams'
		]);
		expect(parseSoundTags('screams')).toEqual([]);
	});

	it('reads a pack’s tags, and leaves a sound with none it knows untagged', () => {
		expect(tagsOf(['voices'])).toEqual(['voices']);
		expect(tagsOf(['whalesong'])).toBeUndefined();
		expect(tagsOf(undefined)).toBeUndefined();
		expect(tagsOf('voices')).toBe('bad-sound');
	});

	it('skips a sound with any of the chosen tags', () => {
		expect(skipsSound(['voices', 'thunder'], ['thunder'])).toBe(true);
		expect(skipsSound(['voices'], ['thunder'])).toBe(false);
		expect(skipsSound(undefined, ['thunder'])).toBe(false);
		expect(skipsSound(['voices'], [])).toBe(false);
	});
});
