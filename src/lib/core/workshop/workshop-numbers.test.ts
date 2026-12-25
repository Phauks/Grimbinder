import { expect, it } from 'vitest';
import { addedByDay, byVersion, dayName, gained, type NumbersDay } from './workshop-numbers.ts';

const DAY = 24 * 60 * 60 * 1000;
const day = (name: string) => Date.parse(`${name}T00:00:00Z`) / DAY;

const days: NumbersDay[] = [
	[day('2026-12-01'), 1000000, 5, 0, 0],
	[day('2026-12-01'), 0, 0, 0, 2],
	[day('2026-12-20'), 1000000, 1, 0, 0],
	[day('2026-12-20'), 2000000, 3, 4, 0],
	[day('2026-12-21'), 0, 0, 0, -3]
];

it('names a day as the charts do', () => {
	expect(dayName(day('2026-12-25'))).toBe('2026-12-25');
});

it('adds up what was gained from a day on, never fewer than no favourites', () => {
	expect(gained(days, '2026-12-01')).toEqual({ added: 9, updates: 4, favourites: 0 });
	expect(gained(days.slice(0, 2), '2026-12-01')).toEqual({ added: 5, updates: 0, favourites: 2 });
	expect(gained(days, '2026-12-21')).toEqual({ added: 0, updates: 0, favourites: 0 });
});

it('lists each version downloaded in the time, newest first, without the favourites', () => {
	expect(byVersion(days, '2026-12-02')).toEqual([
		{ version: 2000000, added: 3, updates: 4 },
		{ version: 1000000, added: 1, updates: 0 }
	]);
});

it('gives the chart new downloads by day', () => {
	expect(addedByDay(days.slice(2, 4))).toEqual([
		['2026-12-20', 1],
		['2026-12-20', 3]
	]);
});
