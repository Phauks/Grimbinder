import { packMoments } from '#lib/core/sound/sound-pack.ts';
import type { SoundMoment } from '#lib/core/sound/soundboard.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { soundPacks } from './sound-packs.svelte.ts';

/**
 * The sound a moment plays now, as chosen in Settings > Sound; undefined for none. A sound pack
 * may hold several recordings of one moment, and each time plays one of them at random.
 * While a pack is tried in the demo game, its own sounds play.
 */
export function momentSound(moment: SoundMoment): string | undefined {
	const tried = soundPacks.trial === undefined ? undefined : soundPacks.pack(soundPacks.trial);
	const sound = tried
		? (packMoments(tried)[moment] ?? 'none')
		: preferences.current.momentSounds[moment];
	return sound === 'none' ? undefined : soundPacks.variation(sound, moment);
}
