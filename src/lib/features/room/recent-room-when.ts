import { t } from '#lib/i18n/locale.svelte.ts';

/** When this device last opened a room, and what is special about it: a Public Town, a slow game. */
export function recentRoomWhen(
	{ at, town, slow }: { at: number; town?: boolean; slow?: boolean },
	format: Intl.DateTimeFormat
): string {
	return [
		format.format(at),
		...(slow ? [t('room.slow')] : []),
		...(town ? [t('room.town.title')] : [])
	].join(' · ');
}
