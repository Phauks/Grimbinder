/**
 * The Workshop's charts (Trevor, 2026-12-18, menu option A): the listed items ranked one way.
 * Trending ranks by what each gained in the last week, however long it has been in the Workshop;
 * how long that is narrows any chart, on its own (Trevor, 2026-12-23: "Separate trending from
 * duration of time in workshop").
 */
import type { WorkshopItem } from './workshop.ts';

export const WORKSHOP_CHARTS = [
	'trending',
	'downloads',
	'favourites',
	'newest',
	'updated'
] as const;
export type WorkshopChart = (typeof WORKSHOP_CHARTS)[number];

/** How long an item has been in the Workshop, since it was first published. */
export const WORKSHOP_AGES = ['any', 'week', 'month', 'year'] as const;
export type WorkshopAge = (typeof WORKSHOP_AGES)[number];

export const DAY = 24 * 60 * 60 * 1000;

/** How many days back Trending counts, today included. */
export const TRENDING_DAYS = 7;

const DAYS: Record<WorkshopAge, number> = {
	any: Number.POSITIVE_INFINITY,
	week: 7,
	month: 28,
	year: 365
};

/** What a chart ranks by, most first; the next number settles a tie. */
const RANK: Record<WorkshopChart, (item: WorkshopItem) => readonly number[]> = {
	trending: (item) => [
		item.lately?.favourites ?? 0,
		item.lately?.downloads ?? 0,
		item.favourites,
		item.downloads
	],
	downloads: (item) => [item.downloads, item.favourites],
	favourites: (item) => [item.favourites, item.downloads],
	newest: (item) => [item.published],
	updated: (item) => [item.updated]
};

/** A chart's items, best first; full ties keep the order they came in. */
export function chartItems(items: readonly WorkshopItem[], chart: WorkshopChart): WorkshopItem[] {
	const rank = RANK[chart];
	return [...items].sort((a, b) => {
		const [left, right] = [rank(a), rank(b)];
		const at = left.findIndex((value, i) => value !== right[i]);
		return at === -1 ? 0 : right[at] - left[at];
	});
}

/** The items first published within `age` of `now`. */
export function itemsOfAge(
	items: readonly WorkshopItem[],
	age: WorkshopAge,
	now: number
): WorkshopItem[] {
	const since = now - DAYS[age] * DAY;
	return items.filter((item) => item.published >= since);
}
