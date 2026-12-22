import { describe, expect, it } from 'vitest';
import { chartItems, WORKSHOP_CHARTS } from './workshop-charts.ts';
import type { WorkshopItem } from './workshop.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;

function item(
	id: string,
	daysAgo: number,
	favourites: number,
	downloads: number,
	updated = NOW - daysAgo * DAY
): WorkshopItem {
	return {
		id,
		kind: 'game-mode',
		name: id,
		about: '',
		tags: [],
		author: 'jonah',
		version: 1,
		published: NOW - daysAgo * DAY,
		updated,
		downloads,
		favourites,
		access: 'everyone',
		needs: []
	};
}

const items = [
	item('classic', 90, 50, 900, NOW),
	item('fresh', 2, 3, 10),
	item('fresher', 1, 3, 40),
	item('monthly', 20, 9, 60)
];
const ids = (chart: (typeof WORKSHOP_CHARTS)[number]) =>
	chartItems(items, chart, NOW).map((i) => i.id);

describe('chartItems', () => {
	it('trends what was published lately, by favourites, then downloads', () => {
		expect(ids('trending-week')).toEqual(['fresher', 'fresh']);
		expect(ids('trending-month')).toEqual(['monthly', 'fresher', 'fresh']);
	});

	it('ranks every item by downloads, favourites or date', () => {
		expect(ids('downloads')).toEqual(['classic', 'monthly', 'fresher', 'fresh']);
		expect(ids('favourites')).toEqual(['classic', 'monthly', 'fresher', 'fresh']);
		expect(ids('newest')).toEqual(['fresher', 'fresh', 'monthly', 'classic']);
		expect(ids('updated')).toEqual(['classic', 'fresher', 'fresh', 'monthly']);
	});

	it('keeps the order of items that tie, and leaves the list it was given alone', () => {
		const tied = [item('a', 3, 1, 1), item('b', 3, 1, 1)];
		expect(chartItems(tied, 'downloads', NOW).map((i) => i.id)).toEqual(['a', 'b']);
		chartItems(items, 'downloads', NOW);
		expect(items[1].id).toBe('fresh');
	});
});
