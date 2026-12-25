import { describe, expect, it } from 'vitest';
import type { WorkshopItem } from './workshop.ts';
import {
	DEFAULT_SORT,
	filterItems,
	itemGame,
	nextWorkshopSort,
	sortItems,
	usedTags
} from './workshop-search.ts';

function item(over: Partial<WorkshopItem> & Pick<WorkshopItem, 'id' | 'name'>): WorkshopItem {
	return {
		kind: 'game-mode',
		about: '',
		game: 'botc',
		tags: [],
		author: 'jonah',
		version: 1,
		published: 0,
		updated: 0,
		downloads: 0,
		favourites: 0,
		access: 'everyone',
		needs: [],
		...over
	};
}

const lantern = item({
	id: 'lantern000',
	name: 'Lantern Festival',
	tags: ['Chaotic'],
	players: { min: 7, max: 15 },
	downloads: 512,
	favourites: 96,
	updated: 3
});
const pines = item({
	id: 'pines00000',
	name: 'Whispering Pines',
	kind: 'script',
	author: 'Léa',
	game: 'werewolf',
	tags: ['Chaotic', 'Teensy'],
	downloads: 411,
	favourites: 120,
	updated: 9
});
const wolves = item({
	id: 'wolves0000',
	name: 'Hidden Wolves',
	kind: 'game',
	game: undefined,
	players: { min: 6, max: 15 },
	downloads: 1204,
	favourites: 50,
	updated: 1
});
const all = [wolves, lantern, pines];
const names = (items: WorkshopItem[]) => items.map((i) => i.name);
const gameName = (game: string | undefined) =>
	game === 'botc' ? 'Blood on the Clocktower' : (game ?? '');

describe('usedTags', () => {
	it("offers only the tags the chosen kind's items carry, in the kinds' order", () => {
		expect(usedTags(all)).toEqual(['Chaotic', 'Teensy']);
		expect(usedTags(all, 'script')).toEqual(['Teensy', 'Chaotic']);
		expect(usedTags(all, 'game')).toEqual([]);
	});

	it("leaves out a tag that isn't the kind's own, such as one from an older list", () => {
		const old = { ...pines, tags: ['Beginners welcome' as never, 'Teensy' as const] };
		expect(usedTags([old], 'script')).toEqual(['Teensy']);
	});
});

describe('filterItems', () => {
	it('narrows by what an item says about AI, one that says nothing among neither answer', () => {
		const said = [
			{ ...wolves, ai: { parts: [] } },
			{ ...lantern, ai: { parts: ['words' as const] } },
			pines
		];
		const by = (ai: 'none' | 'used' | 'unknown') =>
			names(filterItems(said, { term: '', tags: [], ai }, gameName));
		expect(by('none')).toEqual(['Hidden Wolves']);
		expect(by('used')).toEqual(['Lantern Festival']);
		expect(by('unknown')).toEqual(['Whispering Pines']);
	});

	it('keeps everything with no words or drop-downs set', () => {
		expect(filterItems(all, { term: '', tags: [] }, gameName)).toEqual(all);
	});

	it('narrows by kind and by game, a game being found under itself', () => {
		expect(names(filterItems(all, { term: '', kind: 'script', tags: [] }, gameName))).toEqual([
			'Whispering Pines'
		]);
		expect(names(filterItems(all, { term: '', game: 'wolves0000', tags: [] }, gameName))).toEqual([
			'Hidden Wolves'
		]);
		expect(itemGame(lantern)).toBe('botc');
	});

	it('needs every tag picked', () => {
		expect(names(filterItems(all, { term: '', tags: ['Chaotic', 'Teensy'] }, gameName))).toEqual([
			'Whispering Pines'
		]);
	});

	it('matches each word in the name, author, tags or game, ignoring case and accents', () => {
		expect(names(filterItems(all, { term: 'lea pines', tags: [] }, gameName))).toEqual([
			'Whispering Pines'
		]);
		expect(names(filterItems(all, { term: 'clocktower', tags: [] }, gameName))).toEqual([
			'Lantern Festival'
		]);
		expect(filterItems(all, { term: 'lantern wolves', tags: [] }, gameName)).toEqual([]);
	});
});

describe('filterItems by type', () => {
	it("keeps characters of the type picked, in that type's game", () => {
		const outlaw = item({ id: 'imp0000000', name: 'Outlaw', kind: 'character', type: 'demon' });
		const wolf = item({
			id: 'wolf000000',
			name: 'Wolf',
			kind: 'character',
			game: 'werewolf',
			type: 'demon'
		});
		const found = filterItems(
			[outlaw, wolf, lantern],
			{ term: '', tags: [], type: { game: 'werewolf', type: 'demon' } },
			gameName
		);
		expect(names(found)).toEqual(['Wolf']);
	});
});

describe('sortItems', () => {
	it('lists the most downloaded first by default', () => {
		expect(names(sortItems(all, DEFAULT_SORT))).toEqual([
			'Hidden Wolves',
			'Lantern Festival',
			'Whispering Pines'
		]);
	});

	it('sorts names A to Z and puts any number of players last', () => {
		expect(names(sortItems(all, { column: 'name', descending: false }))).toEqual([
			'Hidden Wolves',
			'Lantern Festival',
			'Whispering Pines'
		]);
		expect(names(sortItems(all, { column: 'players', descending: false }))).toEqual([
			'Hidden Wolves',
			'Lantern Festival',
			'Whispering Pines'
		]);
	});

	it('sorts games A to Z by the name the screen shows', () => {
		const shown = (i: WorkshopItem) => gameName(i.game);
		expect(names(sortItems(all, { column: 'game', descending: false }, shown))).toEqual([
			'Hidden Wolves',
			'Lantern Festival',
			'Whispering Pines'
		]);
	});

	it('sorts the newest update first', () => {
		expect(names(sortItems(all, { column: 'updated', descending: true }))).toEqual([
			'Whispering Pines',
			'Lantern Festival',
			'Hidden Wolves'
		]);
	});
});

describe('nextWorkshopSort', () => {
	it('starts numbers biggest first and names A to Z, turns round, then goes back', () => {
		const favourites = nextWorkshopSort(DEFAULT_SORT, 'favourites');
		expect(favourites).toEqual({ column: 'favourites', descending: true });
		const turned = nextWorkshopSort(favourites, 'favourites');
		expect(turned).toEqual({ column: 'favourites', descending: false });
		expect(nextWorkshopSort(turned, 'favourites')).toBeUndefined();
		expect(nextWorkshopSort(undefined, 'downloads')).toEqual(DEFAULT_SORT);
		expect(nextWorkshopSort(DEFAULT_SORT, 'name')).toEqual({ column: 'name', descending: false });
		expect(nextWorkshopSort(DEFAULT_SORT, 'game')).toEqual({ column: 'game', descending: false });
	});
});
