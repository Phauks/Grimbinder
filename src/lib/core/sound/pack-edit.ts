/**
 * Editing a sound pack (Trevor, 2026-12-22, "Build both"): recordings added to it, each on the
 * row its file name says or on one picked, and a row cleared. Each edit gives a new pack.
 */
import {
	recordingSounds,
	type PackMusic,
	type PackRecording,
	type PackSound,
	type SoundPack
} from './sound-pack.ts';
import type { SoundTag } from './sound-tags.ts';
import { isSoundMoment, type SoundMoment } from './soundboard.ts';

/** The editor's rows for music: under the day, under the night, or either. */
export const MUSIC_SLOTS = ['music-day', 'music-night', 'music-any'] as const;
type MusicSlot = (typeof MUSIC_SLOTS)[number];

/** A row of the editor: a moment, music, or the recordings that name neither. */
export type PackSlot = SoundMoment | MusicSlot | 'other';

/** The row a sound is in. */
export const slotOf = ({ moment, music }: PackSound): PackSlot =>
	moment ?? (music ? `music-${music}` : 'other');

/** What a sound in a row says of itself. */
function placed(slot: PackSlot): Pick<PackSound, 'moment' | 'music'> {
	if (isSoundMoment(slot)) return { moment: slot };
	return slot === 'other' ? {} : { music: slot.slice('music-'.length) as PackMusic };
}

/** A sound with nothing said of where it plays. */
function unplaced(sound: PackSound): PackSound {
	const { moment: _moment, music: _music, ...rest } = sound;
	void _moment;
	void _music;
	return rest;
}

/** The pack's recordings in a row. */
export function soundsFor(pack: SoundPack, slot: PackSlot): PackSound[] {
	return pack.sounds.filter((sound) => slotOf(sound) === slot);
}

/**
 * The pack with these recordings in it. One named as a sound already there takes its place,
 * so a new take is the same file saved again; any other is added, so a moment can have
 * several. With `slot` they go there whatever their names say.
 */
export function withRecordings(
	pack: SoundPack,
	recordings: readonly PackRecording[],
	slot?: PackSlot
): SoundPack {
	const added = recordingSounds(recordings).map((sound): PackSound =>
		slot ? { ...unplaced(sound), ...placed(slot) } : sound
	);
	const kept = pack.sounds.map((sound) => {
		const take = added.find((a) => a.id === sound.id);
		if (!take) return sound;
		// Its licence, credit and name stay; the file says no more than its sound and row.
		const row = slot ?? (slotOf(sound) === 'other' ? slotOf(take) : slotOf(sound));
		return { ...unplaced(sound), audio: take.audio, ...placed(row) };
	});
	const fresh = added.filter((a) => !pack.sounds.some((sound) => sound.id === a.id));
	return { ...pack, sounds: [...kept, ...fresh] };
}

/** The pack with none of a slot's recordings. */
export function withoutSounds(pack: SoundPack, slot: PackSlot): SoundPack {
	return { ...pack, sounds: pack.sounds.filter((sound) => slotOf(sound) !== slot) };
}

/** The pack with these recordings tagged so, by their id; none leaves a sound untagged. */
export function withTags(pack: SoundPack, tags: ReadonlyMap<string, SoundTag[]>): SoundPack {
	const sounds = pack.sounds.map((sound) => {
		const chosen = tags.get(sound.id);
		if (!chosen) return sound;
		const { tags: _tags, ...rest } = sound;
		void _tags;
		return chosen.length ? { ...rest, tags: chosen } : rest;
	});
	return { ...pack, sounds };
}
