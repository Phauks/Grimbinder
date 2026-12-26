/**
 * Sound packs (Trevor, 2026-12-18: "Make sounds its own workshop item"): recordings a device can
 * play for a game's moments and from the pane's Sounds, beside the app's own. A pack belongs to
 * no game: its sounds join every moment's drop-down, and a sound may name the moment it suits,
 * which Use for game moments sets (Trevor picked A, 2026-12-18).
 *
 * The file is plain JSON, so anyone can write one by hand:
 *
 *     { "kind": "sound-pack", "format": 1, "id": "harbour", "name": "Harbour Sounds",
 *       "sounds": [{ "id": "fog-horn", "name": "Harbour fog horn", "moment": "dusk",
 *                    "licence": "CC0", "credit": "J. Doe, Freesound",
 *                    "audio": "data:audio/ogg;base64,…" }] }
 *
 * A sound is its recording as a `data:` address, so a pack plays with no signal and fetches
 * nothing. It is data only: nothing in a pack is run (Trevor, 2026-12-17).
 */
import { creditsInFile, type Credit } from '#lib/core/data/credits.ts';
import { isObject } from '#lib/core/data/validate.ts';
import type { AmbienceScene } from './ambience.ts';
import { parseSoundTags, type SoundTag } from './sound-tags.ts';
import { isSoundMoment, packSoundId, type SoundMoment } from './soundboard.ts';

export { isPackSoundId, packSoundId, parsePackSoundId } from './soundboard.ts';

export const SOUND_PACK_KIND = 'sound-pack';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const SOUND_PACK_FORMAT = 1;
/**
 * The largest pack file, in characters of JSON: about six minutes of MP3 at 128 kbps, for
 * music (Trevor, 2026-12-22), and still quick for a phone to load from its room.
 */
export const MAX_SOUND_PACK_CHARS = 8_000_000;
export const MAX_PACK_SOUNDS = 50;
export const MAX_SOUND_PACK_NAME = 60;
export const MAX_SOUND_PACK_AUTHOR = 60;
export const MAX_SOUND_PACK_ABOUT = 2000;
export const MAX_SOUND_NAME = 60;
export const MAX_SOUND_LICENCE = 60;
export const MAX_SOUND_CREDIT = 120;
/** A pack's or a sound's id: lower-case letters, digits and hyphens. */
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
/** The recordings browsers play, by the type a data address names, as people know them. */
export const SOUND_TYPES: Readonly<Record<string, string>> = {
	mpeg: 'MP3',
	mp3: 'MP3',
	ogg: 'Ogg',
	opus: 'Opus',
	webm: 'WebM',
	mp4: 'MP4',
	aac: 'AAC',
	wav: 'WAV',
	'x-wav': 'WAV'
};
const DATA_AUDIO = new RegExp(
	`^data:audio/(${Object.keys(SOUND_TYPES).join('|')});base64,[A-Za-z0-9+/]+=*$`
);

/** What a pack's music plays under. */
export const PACK_MUSIC = ['day', 'night', 'any'] as const;
export type PackMusic = (typeof PACK_MUSIC)[number];

/** One recording in a pack. */
export interface PackSound {
	id: string;
	name: string;
	/** The recording, as a `data:audio/…;base64,` address. */
	audio: string;
	/** The game moment it suits, which Use for game moments sets. */
	moment?: SoundMoment;
	/**
	 * Music, looped under the day, the night or either in place of the day and night sound; a
	 * sound is for a moment or music, not both.
	 */
	music?: PackMusic;
	/** Plays until stopped, as a heartbeat does. */
	loop?: true;
	/** What it holds that a listener may choose to skip (`sound-tags.ts`). */
	tags?: SoundTag[];
	/** Its licence, as the recording's source gives it (CC0, CC BY 4.0, Public domain). */
	licence?: string;
	/** Who made or recorded it, and where it is from. */
	credit?: string;
	/** The same, a credit each (its Workshop item's credits); shown in place of `credit`. */
	people?: Credit[];
}

export interface SoundPack {
	kind: typeof SOUND_PACK_KIND;
	format: typeof SOUND_PACK_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
	sounds: PackSound[];
}

/** Why a file isn't a pack this app can use. */
export type SoundPackProblem =
	| 'not-a-pack'
	| 'other-format'
	| 'too-large'
	| 'no-id'
	| 'no-name'
	| 'too-long'
	| 'no-sounds'
	| 'too-many'
	| 'bad-sound';

export type SoundPackRead =
	{ ok: true; pack: SoundPack } | { ok: false; problem: SoundPackProblem; where?: string };

/** Whether parsed JSON says it is a sound pack (of any format), so Add can route it here. */
export function isSoundPackFile(json: unknown): boolean {
	return isObject(json) && json.kind === SOUND_PACK_KIND;
}

/** Whether a string is a recording a pack may hold: a `data:` audio address. */
export function isRecording(value: unknown): value is string {
	return typeof value === 'string' && DATA_AUDIO.test(value);
}

const fail = (problem: SoundPackProblem, where?: string): SoundPackRead => ({
	ok: false,
	problem,
	...(where ? { where } : {})
});

function optionalText(value: unknown, max: number): string | undefined | false {
	if (value === undefined) return undefined;
	if (typeof value !== 'string') return false;
	const text = value.trim();
	if (text.length > max) return false;
	return text || undefined;
}

function readSound(value: unknown): PackSound | undefined {
	if (!isObject(value)) return undefined;
	if (typeof value.id !== 'string' || !ID.test(value.id)) return undefined;
	const name = optionalText(value.name, MAX_SOUND_NAME);
	if (!name || !isRecording(value.audio)) return undefined;
	if (value.moment !== undefined && !isSoundMoment(value.moment)) return undefined;
	if (value.music !== undefined) {
		if (!(PACK_MUSIC as readonly unknown[]).includes(value.music) || value.moment) return undefined;
	}
	if (value.loop !== undefined && value.loop !== true) return undefined;
	if (value.tags !== undefined && !Array.isArray(value.tags)) return undefined;
	const tags = parseSoundTags(value.tags);
	const licence = optionalText(value.licence, MAX_SOUND_LICENCE);
	const credit = optionalText(value.credit, MAX_SOUND_CREDIT);
	if (licence === false || credit === false) return undefined;
	const people = creditsInFile(value.people);
	return {
		id: value.id,
		name,
		audio: value.audio,
		...(value.moment ? { moment: value.moment } : {}),
		...(value.music ? { music: value.music as PackMusic } : {}),
		...(value.loop ? { loop: true as const } : {}),
		...(tags.length ? { tags } : {}),
		...(licence ? { licence } : {}),
		...(credit ? { credit } : {}),
		...(people.length ? { people } : {})
	};
}

/** A pack from parsed JSON, or what is wrong with it. `size` is the file's length, if known. */
export function readSoundPack(json: unknown, size?: number): SoundPackRead {
	if (!isSoundPackFile(json)) return fail('not-a-pack');
	const file = json as Record<string, unknown>;
	if (file.format !== SOUND_PACK_FORMAT) return fail('other-format');
	if ((size ?? JSON.stringify(file).length) > MAX_SOUND_PACK_CHARS) return fail('too-large');
	if (typeof file.id !== 'string' || !ID.test(file.id)) return fail('no-id', 'id');
	const name = optionalText(file.name, MAX_SOUND_PACK_NAME);
	if (name === false) return fail('too-long', 'name');
	if (!name) return fail('no-name', 'name');
	const author = optionalText(file.author, MAX_SOUND_PACK_AUTHOR);
	if (author === false) return fail('too-long', 'author');
	const about = optionalText(file.about, MAX_SOUND_PACK_ABOUT);
	if (about === false) return fail('too-long', 'about');
	if (!Array.isArray(file.sounds) || file.sounds.length === 0) return fail('no-sounds', 'sounds');
	if (file.sounds.length > MAX_PACK_SOUNDS) return fail('too-many', 'sounds');
	const sounds: PackSound[] = [];
	const ids = new Set<string>();
	for (const [index, value] of file.sounds.entries()) {
		const sound = readSound(value);
		if (!sound || ids.has(sound.id)) return fail('bad-sound', `sounds[${index}]`);
		ids.add(sound.id);
		sounds.push(sound);
	}
	return {
		ok: true,
		pack: {
			kind: SOUND_PACK_KIND,
			format: SOUND_PACK_FORMAT,
			id: file.id,
			name,
			...(author ? { author } : {}),
			...(about ? { about } : {}),
			sounds
		}
	};
}

/** The file Download saves and the Workshop publishes. */
export function soundPackText(pack: SoundPack): string {
	return JSON.stringify(pack);
}

/**
 * The moments a pack's sounds name, for Use for game moments: each moment's first sound that
 * names it. Moments no sound names keep what they play.
 */
export function packMoments(pack: SoundPack): Partial<Record<SoundMoment, string>> {
	const moments: Partial<Record<SoundMoment, string>> = {};
	for (const sound of pack.sounds)
		if (sound.moment && !moments[sound.moment])
			moments[sound.moment] = packSoundId(pack.id, sound.id);
	return moments;
}

/**
 * The pack's other recordings of the same moment as `soundId`, itself included: a moment with
 * several plays a different one each time (a sound designer's variations, 2026-12-22).
 */
export function soundVariations(
	pack: SoundPack,
	soundId: string,
	moment: SoundMoment
): readonly PackSound[] {
	const sound = pack.sounds.find((s) => s.id === soundId);
	if (!sound) return [];
	return sound.moment === moment ? pack.sounds.filter((s) => s.moment === moment) : [sound];
}

/** The pack's music for a scene: its own first, then what suits either. */
export function musicFor(pack: SoundPack, scene: AmbienceScene): PackSound[] {
	return [scene, 'any'].flatMap((music) => pack.sounds.filter((sound) => sound.music === music));
}

/** What Use for game moments puts under the day and the night: the pack's first music for each. */
export function packMusic(pack: SoundPack): Partial<Record<AmbienceScene, string>> {
	const first = (scene: AmbienceScene) => {
		const music = musicFor(pack, scene).at(0);
		return music ? { [scene]: packSoundId(pack.id, music.id) } : {};
	};
	return { ...first('day'), ...first('night') };
}

/**
 * The words in a file name that say which moment a recording suits, the most exact first. A
 * sound designer's names (2026-12-22) put who hears it first: `Player_Death` is heard by the
 * player who died, `Lobby_Death` by everyone.
 */
const MOMENT_WORDS: readonly [RegExp, SoundMoment][] = [
	[/\bplayer death\b|\byou(r)? (die|death)\b/, 'youDie'],
	[/\bplayer votes?\b|\byou(r)? vote\b/, 'youVote'],
	[/\bplayer (victory|win)\b|\byou win\b|\bvictory\b/, 'youWin'],
	[/\bplayer (defeat|loss)\b|\byou lose\b|\bdefeat\b/, 'youLose'],
	[/\benter( a)?( private)? chat\b/, 'chatEnter'],
	[/\b(exit|leave)( a)?( private)? chat\b/, 'chatLeave'],
	[/\bplayer joins?\b/, 'playerJoins'],
	[/\bplayer (exits?|leaves?)\b/, 'playerLeaves'],
	[/\btimer starts?\b/, 'timerStart'],
	[/\btimer ends?\b|\btime ?up\b/, 'timeUp'],
	[/\bgame starts?\b/, 'gameStart'],
	[/\bfriend request\b/, 'friendRequest'],
	[/\bnotification\b/, 'notification'],
	[/\bclick\b|\bbutton\b/, 'button'],
	[/\bdusk\b/, 'dusk'],
	[/\bdawn\b/, 'dawn'],
	[/\bexecution\b/, 'execution'],
	[/\btown\b|\badmin ping\b/, 'townCall'],
	[/\b(game ?)?end\b/, 'gameEnd'],
	[/\b(player dies|death)\b/, 'playerDies'],
	[/\bvotes?\b/, 'playerVotes']
];

/** What a file's words say its music plays under: `Music_Night`, `Music_Theme_2`. */
function musicNamed(words: string): PackMusic | undefined {
	if (!/\b(music|theme)\b/.test(words)) return undefined;
	return (words.match(/\b(day|night)\b/)?.[1] as PackMusic | undefined) ?? 'any';
}

/** A sound's name and id from its file's name: `dusk-bell.ogg` is "Dusk bell", for Dusk. */
export function soundFromFileName(
	fileName: string
): Pick<PackSound, 'id' | 'name' | 'moment' | 'music'> {
	const words = fileName
		.replace(/\.[a-z0-9]+$/i, '')
		.replace(/[-_.]+/g, ' ')
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/\s+/g, ' ')
		.trim();
	const name = (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, MAX_SOUND_NAME) || 'Sound';
	const id =
		words
			.toLowerCase()
			.normalize('NFKD')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 40) || 'sound';
	const lower = words.toLowerCase();
	const music = musicNamed(lower);
	if (music) return { id, name, music };
	const moment = MOMENT_WORDS.find(([pattern]) => pattern.test(lower))?.[1];
	return { id, name, ...(moment ? { moment } : {}) };
}

/** A recording picked on the device: its file's name, and the file as a `data:` address. */
export interface PackRecording {
	fileName: string;
	audio: string;
}

/** Recordings as a pack's sounds, each named after its file, with ids that don't repeat. */
export function recordingSounds(recordings: readonly PackRecording[]): PackSound[] {
	const used = new Set<string>();
	return recordings.map(({ fileName, audio }) => {
		const sound = soundFromFileName(fileName);
		let soundId = sound.id;
		for (let n = 2; used.has(soundId); n++) soundId = `${sound.id}-${n}`;
		used.add(soundId);
		return { ...sound, id: soundId, audio };
	});
}

/** A new pack from recordings picked on the device, each named after its file. */
export function packFromRecordings(
	id: string,
	name: string,
	recordings: readonly PackRecording[]
): SoundPack {
	return {
		kind: SOUND_PACK_KIND,
		format: SOUND_PACK_FORMAT,
		id,
		name,
		sounds: recordingSounds(recordings)
	};
}
