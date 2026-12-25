import { remaining, shown, type SharedDayTimer } from '#lib/core/rules/day/day-timer.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

const MINUTE_MS = 60_000;

/**
 * What a shared timer's clock reads: "4:30", or for a slow game's day or night (plan M198) the
 * hours left, "19 h", and the minutes for the last two hours.
 */
export function timeText(timer: SharedDayTimer, now: number): string {
	if (!timer.slow) return shown(timer, now, timer.mode);
	const minutes = Math.ceil(remaining(timer, now) / MINUTE_MS);
	return minutes < 120
		? t('day.slow.minutes', { count: minutes })
		: t('day.slow.hours', { count: Math.round(minutes / 60) });
}
