/**
 * A key's start and end as whole days on this device's calendar (Trevor, 2026-12-19, after
 * Cloudflare's token dates): a key starts at the start of its first day and works through the
 * whole of its last day. Dates are `YYYY-MM-DD`, as a date field holds them.
 */

function dayOf(date: string): Date | undefined {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	if (!match) return undefined;
	return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** The date `time` falls on here. */
export function dateOf(time: number): string {
	const day = new Date(time);
	const two = (n: number) => String(n).padStart(2, '0');
	return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

/** The date `days` after `time`'s. */
export function dateAfter(time: number, days: number): string {
	const day = new Date(time);
	return dateOf(new Date(day.getFullYear(), day.getMonth(), day.getDate() + days).getTime());
}

/** When a key whose first day is `date` starts; undefined when it isn't a date. */
export function startOfDay(date: string): number | undefined {
	return dayOf(date)?.getTime();
}

/** When a key whose last day is `date` stops: the start of the next day. */
export function endOfDay(date: string): number | undefined {
	const day = dayOf(date);
	return day && new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}

/** The last day a key that stops at `expiresAt` works. */
export function lastDay(expiresAt: number): string {
	return dateOf(expiresAt - 1);
}
