/**
 * A scheduled game's Date and Time drop-downs (plan M117): a date is the device's own calendar
 * day as `YYYY-MM-DD`, a time minutes after its midnight in steps of 15, and the two make the
 * start in this device's time zone.
 */
import { SCHEDULE_DAYS_AHEAD } from '#lib/core/schedule/schedule.ts';

export const TIME_STEP_MINUTES = 15;

const pad = (n: number) => String(n).padStart(2, '0');

/** A local day as `YYYY-MM-DD`. */
export const dayKey = (d: Date) =>
	`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The days a game may be set on, today first. */
export function scheduleDays(now: number): Date[] {
	const start = new Date(now);
	return Array.from(
		{ length: SCHEDULE_DAYS_AHEAD + 1 },
		(_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
	);
}

/** Minutes after midnight for each time on offer. */
export const scheduleTimes = (): number[] =>
	Array.from({ length: (24 * 60) / TIME_STEP_MINUTES }, (_, i) => i * TIME_STEP_MINUTES);

/** The start a date and time make, in this device's time zone. */
export function startOf(day: string, minutes: number): number {
	const [y, m, d] = day.split('-').map(Number);
	return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60).getTime();
}

/** A start as its date and time, the time rounded down to a step. */
export function partsOf(at: number): { day: string; minutes: number } {
	const d = new Date(at);
	const minutes = d.getHours() * 60 + d.getMinutes();
	return { day: dayKey(d), minutes: minutes - (minutes % TIME_STEP_MINUTES) };
}

/** `hour` o'clock on the day after `now`, where the device is. */
export function tomorrowAt(hour: number, now: number): number {
	const day = new Date(now);
	return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, hour).getTime();
}

/** A new game's start: 7 pm, today if that is still ahead, else tomorrow. */
export function defaultStart(now: number): number {
	const d = new Date(now);
	const today = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 19).getTime();
	if (today > now) return today;
	return tomorrowAt(19, now);
}
