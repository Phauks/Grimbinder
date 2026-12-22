import { describe, expect, it } from 'vitest';
import { soundsFor, withoutSounds, withRecordings } from './pack-edit.ts';
import { packFromRecordings } from './sound-pack.ts';

const AUDIO = 'data:audio/ogg;base64,T2dnUw==';
const TAKE_2 = 'data:audio/ogg;base64,T2dnUzI=';
const file = (fileName: string, audio = AUDIO) => ({ fileName, audio });
const pack = packFromRecordings('mine', 'Mine', [
	file('Lobby_Death_01.wav'),
	file('Lobby_Death_02.wav'),
	file('creak.wav')
]);
const ids = (sounds: { id: string }[]) => sounds.map((sound) => sound.id);

describe('editing a sound pack', () => {
	it('lists a moment’s recordings, and those that name none', () => {
		expect(ids(soundsFor(pack, 'playerDies'))).toEqual(['lobby-death-01', 'lobby-death-02']);
		expect(ids(soundsFor(pack, 'other'))).toEqual(['creak']);
		expect(soundsFor(pack, 'dusk')).toEqual([]);
	});

	it('puts added files on the moments their names say', () => {
		const next = withRecordings(pack, [file('dusk.wav'), file('Lobby_Death_03.wav')]);
		expect(ids(soundsFor(next, 'dusk'))).toEqual(['dusk']);
		expect(soundsFor(next, 'playerDies')).toHaveLength(3);
	});

	it('takes a new recording of the same name in place of the old one', () => {
		const credited = {
			...pack,
			sounds: pack.sounds.map((sound) => ({ ...sound, licence: 'CC0' }))
		};
		const next = withRecordings(credited, [file('Lobby_Death_01.wav', TAKE_2)]);
		expect(next.sounds).toHaveLength(3);
		expect(next.sounds[0]).toMatchObject({
			id: 'lobby-death-01',
			audio: TAKE_2,
			moment: 'playerDies',
			licence: 'CC0'
		});
	});

	it('puts files picked for a row there, whatever their names say', () => {
		const next = withRecordings(pack, [file('dusk.wav'), file('creak.wav')], 'youDie');
		expect(ids(soundsFor(next, 'youDie'))).toEqual(['creak', 'dusk']);
		expect(soundsFor(next, 'dusk')).toEqual([]);
		expect(ids(soundsFor(withRecordings(pack, [file('dusk.wav')], 'other'), 'other'))).toEqual([
			'creak',
			'dusk'
		]);
	});

	it('keeps music on rows of its own', () => {
		const next = withRecordings(pack, [file('Music_Night.mp3'), file('Music_Theme_2.mp3')]);
		expect(ids(soundsFor(next, 'music-night'))).toEqual(['music-night']);
		expect(ids(soundsFor(next, 'music-any'))).toEqual(['music-theme-2']);
		const moved = withRecordings(next, [file('creak.wav')], 'music-day');
		expect(soundsFor(moved, 'music-day')).toMatchObject([{ id: 'creak', music: 'day' }]);
		expect(soundsFor(moved, 'other')).toEqual([]);
		// A new take keeps its row.
		const again = withRecordings(moved, [file('creak.wav', TAKE_2)]);
		expect(soundsFor(again, 'music-day')).toMatchObject([{ id: 'creak', audio: TAKE_2 }]);
	});

	it('clears a row', () => {
		expect(ids(withoutSounds(pack, 'playerDies').sounds)).toEqual(['creak']);
	});
});
