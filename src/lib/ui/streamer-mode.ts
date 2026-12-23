import { formatRoomCode } from '#lib/core/sync/room-code.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';

/**
 * Streamer mode (plan M175): the words that would let a stream's viewers into a room, or find
 * its streamer, drawn covered while it is on. Copy and Share always send the real ones, so
 * only what is drawn goes through here. Reading these in a component follows the setting.
 */
export const streamerMode = (): boolean => preferences.current.streamerMode;

/** One dot per character, spaces kept, so a covered code reads as the same shape. */
export const concealed = (text: string): string => text.replace(/\S/g, '•');

/** A room's join code as a screen shows it: "482 913", or dots. */
export function shownRoomCode(code: string): string {
	const shown = formatRoomCode(code);
	return streamerMode() ? concealed(shown) : shown;
}

/** The account's own email address as a screen shows it. */
export const shownEmail = (email: string): string => (streamerMode() ? t('share.hidden') : email);
