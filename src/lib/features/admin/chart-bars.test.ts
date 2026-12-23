import { expect, it } from 'vitest';
import { daysOfMonth, monthBars, periodBars, type DayValue } from './chart-bars.ts';

const days: DayValue[] = [
	['2026-12-17', 4],
	['2027-02-27', 1],
	['2027-02-28', 2],
	['2027-03-01', 5]
];
const today = '2027-03-02';

it('draws a day each for a week or a month, up to today', () => {
	const { span, bars } = periodBars(days, 7, today);
	expect(span).toBe('day');
	expect(bars.map((bar) => bar.value)).toEqual([0, 0, 0, 1, 2, 5, 0]);
	expect(bars.at(-1)).toMatchObject({ from: today, to: today });
	expect(periodBars(days, 30, today).bars).toHaveLength(30);
});

it('draws thirteen weeks for three months, ending today', () => {
	const { span, bars } = periodBars(days, 90, today);
	expect(span).toBe('week');
	expect(bars).toHaveLength(13);
	expect(bars.at(-1)).toEqual({ from: '2027-02-24', to: today, value: 8 });
	expect(bars[1]).toEqual({ from: '2026-12-09', to: '2026-12-15', value: 0 });
	expect(bars[2].value).toBe(4);
});

it('draws twelve months for a year, and every month there is for all time', () => {
	const year = periodBars(days, 365, today).bars;
	expect(year).toHaveLength(12);
	expect(year[0].from).toBe('2026-04-01');
	expect(year.slice(-4).map((bar) => bar.value)).toEqual([4, 0, 3, 5]);
	expect(periodBars(days, 'all', today).bars).toEqual(year);
	const later = monthBars(days, '2028-01-15');
	expect(later).toHaveLength(14);
	expect(later[0]).toEqual({ from: '2026-12-01', to: '2026-12-31', value: 4 });
});

it('draws every day of a month, those to come too', () => {
	const bars = daysOfMonth(days, '2027-02');
	expect(bars).toHaveLength(28);
	expect(bars.slice(-2).map((bar) => bar.value)).toEqual([1, 2]);
	expect(daysOfMonth(days, '2028-02')).toHaveLength(29);
});
