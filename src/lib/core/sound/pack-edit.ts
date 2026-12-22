/**
 * Editing a sound pack (Trevor, 2026-12-22, "Build both"): recordings added to it, each on the
 * moment its file name says or on one picked, and a moment cleared. Each edit gives a new pack.
 */
import {
	recordingSounds,
	type PackRecording,
	type PackSound,
	type SoundPack
} from './sound-pack.ts';
import { isSoundMoment, type SoundMoment } from './soundboard.ts';

/** A row of the editor: a moment, or the recordings that name none. */
export type PackSlot = SoundMoment | 'other';

/** The pack's recordings for a moment, or those that name none. */
export function soundsFor(pack: SoundPack, slot: PackSlot): PackSound[] {
	return pack.sounds.filter((sound) => (sound.moment ?? 'other') === slot);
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
	const added = recordingSounds(recordings).map((sound): PackSound => {
		if (!slot) return sound;
		const { moment: _named, ...rest } = sound;
		void _named;
		return isSoundMoment(slot) ? { ...rest, moment: slot } : rest;
	});
	const kept = pack.sounds.map((sound) => {
		const take = added.find((a) => a.id === sound.id);
		if (!take) return sound;
		// Its licence, credit and name stay; the file says no more than its sound and moment.
		const { moment: _was, ...rest } = sound;
		void _was;
		const moment = slot ? take.moment : (sound.moment ?? take.moment);
		return { ...rest, audio: take.audio, ...(moment ? { moment } : {}) };
	});
	const fresh = added.filter((a) => !pack.sounds.some((sound) => sound.id === a.id));
	return { ...pack, sounds: [...kept, ...fresh] };
}

/** The pack with none of a slot's recordings. */
export function withoutSounds(pack: SoundPack, slot: PackSlot): SoundPack {
	return { ...pack, sounds: pack.sounds.filter((sound) => (sound.moment ?? 'other') !== slot) };
}
