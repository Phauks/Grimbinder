import { intl } from '#lib/i18n/locale.svelte.ts';

/** The time of day, with the weekday when it isn't today. */
export function clock(at: number): string {
	const today = new Date(at).toDateString() === new Date().toDateString();
	return intl.date(at, {
		...(!today && { weekday: 'short' }),
		hour: 'numeric',
		minute: '2-digit'
	});
}
