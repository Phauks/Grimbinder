import {
	boardSound,
	GAME_SOUNDS,
	isMadeSound,
	isSoundMoment,
	type MomentGroup,
	type SoundMoment
} from '#lib/core/sound/soundboard.ts';
import type { PackSlot } from '#lib/core/sound/pack-edit.ts';
import { isPackSoundId, packSoundId } from '#lib/core/sound/sound-pack.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { soundPacks } from './sound-packs.svelte.ts';

/** A sound's name as the drop-downs show it: a made sound's in the app's words, a recording's own. */
export function soundName(id: string): string {
	if (id === 'none') return t('settings.soundNone');
	if (isMadeSound(id)) return t(`day.timerSound.${id}`);
	if (isPackSoundId(id)) {
		const found = soundPacks.sound(id);
		// A pack's sound is named with its pack; one whose pack is gone says so.
		return found
			? t('settings.packSound', { pack: found.pack.name, sound: found.sound.name })
			: t('settings.packGone');
	}
	return boardSound(id)?.name ?? id;
}

/**
 * Every sound as drop-down options, with None first where a moment can be silent, then the
 * app's own and each sound pack's on this device, named with its pack.
 */
export function soundOptions(withNone: boolean): { value: string; label: string }[] {
	const packed = soundPacks.packs.flatMap((pack) =>
		pack.sounds.map((sound) => packSoundId(pack.id, sound.id))
	);
	return [...(withNone ? ['none'] : []), ...GAME_SOUNDS, ...packed].map((value) => ({
		value,
		label: soundName(value)
	}));
}

/** A group of moments' heading: whose they are, and who hears them. */
export function momentGroupName(group: MomentGroup): string {
	return t(`settings.momentGroup.${group}`);
}

/** A pack editor row's name: a moment's, a kind of music's, or Other sounds. */
export function slotName(slot: PackSlot): string {
	return isSoundMoment(slot) ? momentName(slot) : t(`settings.packEditor.${slot}`);
}

/** A moment's name, as its row is labelled. */
export function momentName(moment: SoundMoment): string {
	return t(`settings.moment.${moment}`);
}
