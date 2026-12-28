/**
 * The bars of a chart over time (the Server page's, and a creator's Workshop numbers): numbers by
 * UTC day, as the server keeps them, put together as days, weeks or months. A day the server left
 * out counts as nothing.
 */

/** How far back a chart looks: a number of days, or everything there is. */
export type BarPeriod = 7 | 30 | 90 | 365 | 'all';

/** `minutes` and `hour` are shorter than a day: those bars start at a time, not on a UTC day. */
export type BarSpan = 'minutes' | 'hour' | 'day' | 'week' | 'month';

/** One bar: the days from `from` to `to`, both `2026-12-23`, or the time it starts, twice. */
export interface ChartBar {
	from: string;
	to: string;
	value: number;
}

export type DayValue = readonly [day: string, value: number];

const DAY = 24 * 60 * 60 * 1000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
export const monthOf = (day: string) => day.slice(0, 7);
/** The last day of a month, `2026-12`. */
const monthEnd = (month: string) => {
	const [year, number] = month.split('-').map(Number);
	return utcDay(Date.UTC(year, number, 0));
};

const total = (days: readonly DayValue[], from: string, to: string) =>
	days.reduce((sum, [day, value]) => (day >= from && day <= to ? sum + value : sum), 0);

/** `count` bars of `size` days each, the last one ending on `last`. */
function dayBars(days: readonly DayValue[], last: string, count: number, size: number): ChartBar[] {
	return Array.from({ length: count }, (_, i) => {
		const end = at(last) - (count - 1 - i) * size * DAY;
		const [from, to] = [utcDay(end - (size - 1) * DAY), utcDay(end)];
		return { from, to, value: total(days, from, to) };
	});
}

/** Every day of a month, `2026-12`, those still to come too, so the chart keeps its width. */
export function daysOfMonth(days: readonly DayValue[], month: string): ChartBar[] {
	const last = monthEnd(month);
	return dayBars(days, last, Number(last.slice(8)), 1);
}

/** Each month up to `today`: from the first day there is, and at least the last twelve. */
export function monthBars(days: readonly DayValue[], today: string, all = true): ChartBar[] {
	const [year, month] = today.split('-').map(Number);
	const first = days.reduce((least, [day]) => (day < least ? day : least), today);
	const [firstYear, firstMonth] = first.split('-').map(Number);
	const since = (year - firstYear) * 12 + month - firstMonth + 1;
	const count = all ? Math.max(12, since) : 12;
	return Array.from({ length: count }, (_, i) => {
		const from = utcDay(Date.UTC(year, month - count + i, 1));
		const to = monthEnd(monthOf(from));
		return { from, to, value: total(days, from, to) };
	});
}

/** Days for a week or a month, weeks for three months, and months beyond. */
export function periodBars(
	days: readonly DayValue[],
	period: BarPeriod,
	today: string
): { span: BarSpan; bars: ChartBar[] } {
	if (period === 'all' || period === 365)
		return { span: 'month', bars: monthBars(days, today, period === 'all') };
	if (period === 90) return { span: 'week', bars: dayBars(days, today, 13, 7) };
	return { span: 'day', bars: dayBars(days, today, period, 1) };
}
