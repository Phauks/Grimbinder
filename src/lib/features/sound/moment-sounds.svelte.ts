import type { SoundMoment } from '#lib/core/sound/soundboard.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { soundPacks } from './sound-packs.svelte.ts';

/**
 * The sound a moment plays now, as chosen in Settings > Sound; undefined for none. A sound pack
 * may hold several recordings of one moment, and each time plays one of them at random.
 */
export function momentSound(moment: SoundMoment): string | undefined {
	const sound = preferences.current.momentSounds[moment];
	return sound === 'none' ? undefined : soundPacks.variation(sound, moment);
}
