import { AGES } from '#lib/core/ages.ts';
import type {
	ScheduleAccount,
	ScheduleChange,
	ScheduleSummary,
	ScheduleView
} from '#lib/core/schedule/schedule.ts';
import { gameOptions } from '#lib/features/modes/game-choice.ts';
import { locale, t } from '#lib/i18n/locale.svelte.ts';

/** A start as people read it: "Thu 24 Dec, 7:30 PM", in the app's language. */
export function whenText(at: number): string {
	return new Intl.DateTimeFormat(locale.current, {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		hour: 'numeric',
		minute: '2-digit'
	}).format(at);
}

/** A day in the Date drop-down: Today, Tomorrow, then "Sat 26 Dec"; always the last with no `index`. */
export function dayText(day: Date, index?: number): string {
	if (index === 0) return t('schedule.today');
	if (index === 1) return t('schedule.tomorrow');
	return new Intl.DateTimeFormat(locale.current, {
		weekday: 'short',
		day: 'numeric',
		month: 'short'
	}).format(day);
}

/** A time in the Time drop-down, from minutes after midnight. */
export function timeText(minutes: number): string {
	return new Intl.DateTimeFormat(locale.current, { hour: 'numeric', minute: '2-digit' }).format(
		new Date(2026, 0, 1, Math.floor(minutes / 60), minutes % 60)
	);
}

/** The games one may offer, by id; an id this build doesn't know is shown as itself. */
export function gameNames(ids: readonly string[]): string {
	const options = gameOptions();
	return ids.map((id) => options.find((o) => o.value === id)?.label ?? id).join(', ');
}

export const nameOf = (person: ScheduleAccount | null | undefined) =>
	person?.username ?? t('schedule.noUsername');

/** A list row's second line: its host, or that one is needed, and how many are going. */
export function rowText(game: ScheduleSummary): string {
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
