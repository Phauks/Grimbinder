/**
 * A nomination clock's own sounds (clock-file.ts), played as a sound pack's are: the Storyteller's
 * device names one and never plays it itself, and the devices Play on names do, each with the
 * clock it loaded from the room (sound/soundboard.svelte.ts).
 */
import { CLOCK_SOUNDS, type ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import {
	packSoundId,
	SOUND_PACK_FORMAT,
	SOUND_PACK_KIND,
	type SoundPack
} from '#lib/core/sound/sound-pack.ts';

/** Named apart from the packs in someone's Library. */
const packId = (clock: ClockFile) => `clock--${clock.id}`;

/** The clock's sounds as a pack; undefined for a clock that has none. */
export function clockSoundPack(clock: ClockFile | undefined): SoundPack | undefined {
	if (!clock?.sounds) return undefined;
	const { sounds, name } = clock;
	return {
		kind: SOUND_PACK_KIND,
		format: SOUND_PACK_FORMAT,
		id: packId(clock),
		name,
		sounds: CLOCK_SOUNDS.flatMap((id) => {
			const audio = sounds[id];
			return audio ? [{ id, name, audio }] : [];
		})
	};
}

/** What the clock plays as a hand is counted; its sound for enough votes comes first. */
export function clockSound(clock: ClockFile | undefined, enough: boolean): string | undefined {
	if (!clock?.sounds) return undefined;
	const id = enough && clock.sounds.enough ? 'enough' : clock.sounds.vote ? 'vote' : undefined;
	return id && packSoundId(packId(clock), id);
}
