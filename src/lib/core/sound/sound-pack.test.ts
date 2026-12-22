import { describe, expect, it } from 'vitest';
import {
	isPackSoundId,
	MAX_SOUND_PACK_CHARS,
	packFromRecordings,
	packMoments,
	packSoundId,
	parsePackSoundId,
	readSoundPack,
	soundFromFileName,
	soundPackText,
	soundVariations
} from './sound-pack.ts';
import { parseMomentSounds } from './soundboard.ts';

const AUDIO = 'data:audio/ogg;base64,T2dnUw==';
const pack = {
	kind: 'sound-pack',
	format: 1,
	id: 'harbour',
	name: 'Harbour Sounds',
	sounds: [
		{ id: 'fog-horn', name: 'Harbour fog horn', moment: 'dusk', licence: 'CC0', audio: AUDIO },
		{ id: 'gulls', name: 'Gulls at first light', moment: 'dawn', audio: AUDIO },
		{ id: 'far-horn', name: 'Fog horn, far', moment: 'dusk', audio: AUDIO },
		{ id: 'creak', name: 'Rope creak', audio: AUDIO, loop: true }
	]
};

describe('sound packs', () => {
	it('reads a pack, and writes it back the same', () => {
		const read = readSoundPack(pack);
		expect(read.ok).toBe(true);
		if (!read.ok) return;
		expect(read.pack.sounds.map((s) => s.id)).toEqual(['fog-horn', 'gulls', 'far-horn', 'creak']);
		expect(readSoundPack(JSON.parse(soundPackText(read.pack)))).toEqual(read);
	});

	it('takes only recordings held in the file, never a link or other data', () => {
		const withSound = (audio: string) => ({ ...pack, sounds: [{ id: 'a', name: 'A', audio }] });
		expect(readSoundPack(withSound('https://example.com/a.mp3'))).toMatchObject({
			ok: false,
			problem: 'bad-sound'
		});
		expect(readSoundPack(withSound('data:text/html;base64,PGI+'))).toMatchObject({ ok: false });
		expect(readSoundPack(withSound('data:audio/mpeg;base64,SUQz')).ok).toBe(true);
	});

	it('says what is wrong with a file it cannot use', () => {
		expect(readSoundPack({ ...pack, kind: 'art-pack' })).toEqual({
			ok: false,
			problem: 'not-a-pack'
		});
		expect(readSoundPack({ ...pack, format: 2 })).toMatchObject({ problem: 'other-format' });
		expect(readSoundPack({ ...pack, sounds: [] })).toMatchObject({ problem: 'no-sounds' });
		expect(readSoundPack({ ...pack, name: ' ' })).toMatchObject({ problem: 'no-name' });
		expect(
			readSoundPack({ ...pack, sounds: [pack.sounds[0], { ...pack.sounds[1], id: 'fog-horn' }] })
		).toMatchObject({ problem: 'bad-sound', where: 'sounds[1]' });
		expect(
			readSoundPack({ ...pack, sounds: [{ ...pack.sounds[0], moment: 'lunch' }] })
		).toMatchObject({ problem: 'bad-sound' });
		expect(readSoundPack(pack, MAX_SOUND_PACK_CHARS + 1)).toMatchObject({ problem: 'too-large' });
	});

	it('names each sound by its pack, so a moment can keep it', () => {
		expect(packSoundId('harbour', 'gulls')).toBe('pack:harbour:gulls');
		expect(parsePackSoundId('pack:harbour:gulls')).toEqual({ pack: 'harbour', sound: 'gulls' });
		expect(isPackSoundId('temple-bell')).toBe(false);
		// Kept while the pack is away; playing it then plays the moment's default.
		expect(parseMomentSounds({ dusk: 'pack:harbour:fog-horn' }).dusk).toBe('pack:harbour:fog-horn');
	});

	// Trevor picked A (2026-12-18): Use for game moments puts each sound on the moment it names.
	it('gives each moment a sound names its first sound for it', () => {
		const read = readSoundPack(pack);
		if (!read.ok) throw new Error(read.problem);
		expect(packMoments(read.pack)).toEqual({
			dusk: 'pack:harbour:fog-horn',
			dawn: 'pack:harbour:gulls'
		});
	});
});

describe('a pack made from recordings', () => {
	it('names each sound after its file, and the moment the name says', () => {
		expect(soundFromFileName('dusk-temple_bell.ogg')).toEqual({
			id: 'dusk-temple-bell',
			name: 'Dusk temple bell',
			moment: 'dusk'
		});
		expect(soundFromFileName('Rope creak.mp3')).toEqual({ id: 'rope-creak', name: 'Rope creak' });
		expect(soundFromFileName('time up.wav').moment).toBe('timeUp');
	});

	// The names in a sound designer's sheet (Trevor, 2026-12-22), each with a number for its take.
	it.each([
		['Player_Death_01.wav', 'youDie'],
		['Player_EnterChat.wav', 'chatEnter'],
		['Player_ExitChat.wav', 'chatLeave'],
		['Player_Victory.wav', 'youWin'],
		['Player_Defeat.wav', 'youLose'],
		['Lobby_Death.wav', 'playerDies'],
		['Lobby_TimerStart_2.wav', 'timerStart'],
		['Lobby_TimerEnd.wav', 'timeUp'],
		['Lobby_PlayerJoin.wav', 'playerJoins'],
		['Lobby_PlayerExit.wav', 'playerLeaves'],
		['Lobby_GameStart.wav', 'gameStart'],
		['Lobby_GameEnd.wav', 'gameEnd'],
		['Lobby_AdminPing.wav', 'townCall'],
		['Menu_Click.wav', 'button'],
		['Menu_FriendRequest.wav', 'friendRequest'],
		['Menu_Notification.wav', 'notification']
	])('puts %s on %s', (fileName, moment) => {
		expect(soundFromFileName(fileName).moment).toBe(moment);
	});

	it('gives a moment every recording that names it, and any other sound itself alone', () => {
		const read = readSoundPack(pack);
		if (!read.ok) throw new Error(read.problem);
		const ids = (id: string, moment: 'dusk' | 'dawn') =>
			soundVariations(read.pack, id, moment).map((s) => s.id);
		expect(ids('fog-horn', 'dusk')).toEqual(['fog-horn', 'far-horn']);
		// Chosen by hand for another moment, it plays as chosen.
		expect(ids('fog-horn', 'dawn')).toEqual(['fog-horn']);
	});

	it('gives two files of one name their own ids, and reads back as a pack', () => {
		const pack = packFromRecordings('mine', 'Mine', [
			{ fileName: 'bell.ogg', audio: AUDIO },
			{ fileName: 'bell.mp3', audio: AUDIO }
		]);
		expect(pack.sounds.map((s) => s.id)).toEqual(['bell', 'bell-2']);
		expect(readSoundPack(pack)).toEqual({ ok: true, pack });
	});
});
