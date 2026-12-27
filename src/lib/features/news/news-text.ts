import type { AdminNewsPost } from '#lib/core/news/news.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** "January 8, 2027", or "Jan 8, 2027" in a list. */
export const dayText = (at: number, month: 'long' | 'short' = 'short') =>
	intl.date(at, { day: 'numeric', month, year: 'numeric' });

/** When a post that isn't live goes live, or that it is a draft. */
export const whenLive = ({ at }: Pick<AdminNewsPost, 'at'>) =>
	at === null
		? t('news.draft')
		: intl.date(at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** A video's length, as players show it: "4:40". */
export function lengthText(seconds: number): string {
	const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
	const two = (n: number) => String(n).padStart(2, '0');
	return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export const sizeText = (bytes: number) =>
	t('news.size', { size: intl.number(Math.max(0.1, bytes / 1e6), { maximumFractionDigits: 1 }) });

/** Nine in the morning on the day after `now`, where the device is. */
export function tomorrowMorning(now: number): number {
	const day = new Date(now);
	day.setDate(day.getDate() + 1);
	return day.setHours(9, 0, 0, 0);
}
