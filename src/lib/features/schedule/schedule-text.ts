import { AGES } from '#lib/core/ages.ts';
import type {
	ScheduleAccount,
	ScheduleChange,
	ScheduleSummary,
	ScheduleView
} from '#lib/core/schedule/schedule.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** A start as people read it: "Thu, December 24 at 7:30 PM", in the app's language. */
export function whenText(at: number): string {
	return intl.date(at, 'weekdayTime');
}

/** A day in the Date drop-down: Today, Tomorrow, then "Sat, December 26"; always the last with no `index`. */
export function dayText(day: Date, index?: number): string {
	if (index === 0) return t('schedule.today');
	if (index === 1) return t('schedule.tomorrow');
	return intl.date(day, 'weekday');
}

/** A time in the Time drop-down, from minutes after midnight. */
export function timeText(minutes: number): string {
	return intl.date(new Date(2026, 0, 1, Math.floor(minutes / 60), minutes % 60), 'time');
}

/** A start's time alone: "9:00 PM". */
export function clockText(at: number): string {
	return intl.date(at, 'time');
}

export const nameOf = (person: ScheduleAccount | null | undefined) =>
	person?.username ?? t('schedule.noUsername');

/** A list row's second line: its host, or that one is needed, and how many are going; or cancelled. */
export function rowText(game: ScheduleSummary): string {
	if (game.cancelled) return t('schedule.cancelled');
	const counts = { going: game.going, seats: game.seats };
	return game.host
		? t('schedule.rowHost', { host: nameOf(game.host), ...counts })
		: t('schedule.rowNeeded', counts);
}

/** Where it shows: Public and its groups, or only its link. */
export function visibilityText(view: ScheduleView): string {
	const names = [...(view.public ? [t('schedule.public')] : []), ...view.groups.map((g) => g.name)];
	return names.join(', ') || t('schedule.linkOnly');
}

/** Why a change was turned down, for a toast. */
export const refusedText = (change: Extract<ScheduleChange, { ok: false }>) =>
	change.reason === 'age'
		? t('schedule.refused.age', { age: AGES['public-games'] })
		: t(`schedule.refused.${change.reason}`);
