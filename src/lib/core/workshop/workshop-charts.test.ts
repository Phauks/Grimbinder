import { describe, expect, it } from 'vitest';
import { chartItems, itemsOfAge, type WorkshopAge, type WorkshopChart } from './workshop-charts.ts';
import type { WorkshopItem } from './workshop.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;

function item(
	id: string,
	daysAgo: number,
	favourites: number,
	downloads: number,
	lately?: WorkshopItem['lately'],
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
		lately,
		access: 'everyone',
		needs: []
	};
}

const items = [
	item('classic', 90, 50, 900, { downloads: 30, favourites: 2 }, NOW),
	item('fresh', 2, 3, 10),
	item('fresher', 1, 3, 40, { downloads: 40, favourites: 3 }),
	item('monthly', 20, 9, 60, { downloads: 35, favourites: 2 })
];
const ids = (chart: WorkshopChart) => chartItems(items, chart).map((i) => i.id);
const aged = (age: WorkshopAge) => itemsOfAge(items, age, NOW).map((i) => i.id);

describe('chartItems', () => {
	it('trends by what each gained lately, favourites first, however old it is', () => {
		expect(ids('trending')).toEqual(['fresher', 'monthly', 'classic', 'fresh']);
	});

	it('ranks every item by downloads, favourites or date', () => {
		expect(ids('downloads')).toEqual(['classic', 'monthly', 'fresher', 'fresh']);
		expect(ids('favourites')).toEqual(['classic', 'monthly', 'fresher', 'fresh']);
		expect(ids('newest')).toEqual(['fresher', 'fresh', 'monthly', 'classic']);
		expect(ids('updated')).toEqual(['classic', 'fresher', 'fresh', 'monthly']);
	});

	it('keeps the order of items that tie, and leaves the list it was given alone', () => {
		const tied = [item('a', 3, 1, 1), item('b', 3, 1, 1)];
		expect(chartItems(tied, 'downloads').map((i) => i.id)).toEqual(['a', 'b']);
		chartItems(items, 'downloads');
		expect(items[1].id).toBe('fresh');
	});
});

describe('itemsOfAge', () => {
	it('keeps what was first published that lately, in the order it came', () => {
		expect(aged('any')).toEqual(['classic', 'fresh', 'fresher', 'monthly']);
		expect(aged('year')).toEqual(['classic', 'fresh', 'fresher', 'monthly']);
		expect(aged('month')).toEqual(['fresh', 'fresher', 'monthly']);
		expect(aged('week')).toEqual(['fresh', 'fresher']);
	});
});
