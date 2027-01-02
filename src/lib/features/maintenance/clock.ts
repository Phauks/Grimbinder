import { intl } from '#lib/i18n/locale.svelte.ts';

/** From here on, a weekday alone could be this week's or the next. */
const WEEK_MS = 6 * 24 * 60 * 60_000;

/** Days away, so its time is written with its date. */
export const daysAway = (at: number): boolean => Math.abs(at - Date.now()) > WEEK_MS;

/** The time of day, with the weekday when it isn't today, and the date when that is days away. */
export function clock(at: number): string {
	const today = new Date(at).toDateString() === new Date().toDateString();
	return intl.date(at, {
		...(!today && { weekday: 'short' }),
		...(daysAway(at) && { month: 'long', day: 'numeric' }),
		hour: 'numeric',
		minute: '2-digit'
	});
}
