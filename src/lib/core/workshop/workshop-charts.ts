/**
 * The Workshop's charts (Trevor, 2026-12-18, menu option A): the listed items ranked one way.
 * Trending ranks what was first published in the last week or month by favourites, so a new
 * item can lead it; the other charts rank everything.
 */
import type { WorkshopItem } from './workshop.ts';

export const WORKSHOP_CHARTS = [
	'trending-week',
	'trending-month',
	'downloads',
	'favourites',
	'newest',
	'updated'
] as const;
export type WorkshopChart = (typeof WORKSHOP_CHARTS)[number];

const DAY = 24 * 60 * 60 * 1000;

/** How far back a chart looks for first publishing; the others take every item. */
const WINDOW: Partial<Record<WorkshopChart, number>> = {
	'trending-week': 7 * DAY,
	'trending-month': 28 * DAY
};

/** What a chart ranks by, most first; the next number settles a tie. */
const RANK: Record<WorkshopChart, (item: WorkshopItem) => readonly number[]> = {
	'trending-week': (item) => [item.favourites, item.downloads, item.published],
	'trending-month': (item) => [item.favourites, item.downloads, item.published],
	downloads: (item) => [item.downloads, item.favourites],
	favourites: (item) => [item.favourites, item.downloads],
	newest: (item) => [item.published],
	updated: (item) => [item.updated]
};

/** A chart's items, best first; full ties keep the order they came in. */
export function chartItems(
	items: readonly WorkshopItem[],
	chart: WorkshopChart,
	now: number
): WorkshopItem[] {
	const since = now - (WINDOW[chart] ?? Number.POSITIVE_INFINITY);
	const rank = RANK[chart];
	return items
		.filter((item) => item.published >= since)
		.sort((a, b) => {
			const [left, right] = [rank(a), rank(b)];
			const at = left.findIndex((value, i) => value !== right[i]);
			return at === -1 ? 0 : right[at] - left[at];
		});
}
