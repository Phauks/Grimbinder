import { describe, expect, it } from 'vitest';
import {
	extrasFor,
	fewTried,
	frontItems,
	gamesFor,
	gameWithExtras,
	looksAndSounds,
	nextOf
} from './workshop-discover.ts';
import type { WorkshopItem } from './workshop.ts';

const DAY = 24 * 60 * 60 * 1000;

function item(id: string, more: Partial<WorkshopItem> = {}): WorkshopItem {
	return {
		id,
		kind: 'game',
		name: id,
		about: '',
		tags: [],
		author: 'jonah',
		version: 1,
		published: 0,
		updated: 0,
		downloads: 0,
		favourites: 0,
		access: 'everyone',
		needs: [],
		...more
	};
}
const ids = (items: readonly WorkshopItem[]) => items.map((i) => i.id);
const nothing = () => false;

describe('frontItems', () => {
	const items = [
		item('old', { published: 1 }),
		item('new', { published: 9 }),
		item('first-pick', { picked: 5 }),
		item('newer', { published: 10 }),
		item('last-pick', { picked: 6 })
	];

	it('leads with the newest pick and fills the places left with new items', () => {
		const front = frontItems(items);
		expect(ids(front.items)).toEqual(['last-pick', 'first-pick', 'newer']);
		expect(front.picked).toBe(2);
	});

	it('shows what is new when nothing is picked, and only three picks when there are more', () => {
		const none = frontItems(items.filter((i) => !i.picked));
		expect(ids(none.items)).toEqual(['newer', 'new', 'old']);
		expect(none.picked).toBe(0);
		const many = [1, 2, 3, 4].map((at) => item(`pick-${at}`, { picked: at }));
		expect(ids(frontItems(many).items)).toEqual(['pick-4', 'pick-3', 'pick-2']);
	});
});

describe('gamesFor', () => {
	const games = [
		item('small', { players: { min: 3, max: 6 }, downloads: 90 }),
		item('any'),
		item('big', { players: { min: 6, max: 15 }, downloads: 40 }),
		item('popular', { players: { min: 5, max: 10 }, downloads: 50 }),
		item('rule', { kind: 'special-rule' })
	];

	it('keeps the games that many can play, the popular first', () => {
		expect(ids(gamesFor(games, 8, nothing))).toEqual(['popular', 'big', 'any']);
		expect(ids(gamesFor(games, 6, nothing))).toEqual(['small', 'popular', 'big', 'any']);
	});

	it('puts what the reader has at the end, still in the row', () => {
		expect(ids(gamesFor(games, 8, (id) => id === 'popular'))).toEqual(['big', 'any', 'popular']);
	});
});

describe('extras for a game', () => {
	const items = [
		item('last-orders'),
		item('late-night', { kind: 'special-rule', game: 'last-orders' }),
		item('happy-hour', { kind: 'game-mode', game: 'last-orders', downloads: 3 }),
		item('full-moon', { kind: 'special-rule', game: 'werewolf' }),
		item('snow', { kind: 'background' })
	];

	it('are what the Workshop has for it, never the game itself', () => {
		expect(ids(extrasFor(items, 'last-orders', nothing))).toEqual(['happy-hour', 'late-night']);
	});

	it('are for the game played last that has any, else the one with the most', () => {
		expect(gameWithExtras(items, ['mafia', 'werewolf', 'last-orders'])).toEqual({
			game: 'werewolf',
			played: true
		});
		expect(gameWithExtras(items, ['mafia'])).toEqual({ game: 'last-orders', played: false });
		expect(gameWithExtras([item('last-orders')], ['last-orders'])).toBeUndefined();
	});
});

it('looksAndSounds takes one of each kind in turn', () => {
	const items = [
		item('snow', { kind: 'background', downloads: 9 }),
		item('rain', { kind: 'background', downloads: 8 }),
		item('ivy', { kind: 'laurel' }),
		item('bells', { kind: 'sound-pack' }),
		item('werewolf')
	];
	expect(ids(looksAndSounds(items, nothing))).toEqual(['snow', 'ivy', 'bells', 'rain']);
	expect(ids(looksAndSounds(items, (id) => id === 'snow'))).toEqual([
		'ivy',
		'bells',
		'rain',
		'snow'
	]);
});

describe('fewTried', () => {
	const items = [
		...Array.from({ length: 12 }, (_, i) => item(`rule-${i}`, { kind: 'special-rule' })),
		item('mafia'),
		item('loved', { downloads: 500 })
	];

	it('leaves out what many have, and mixes the kinds', () => {
		const few = ids(fewTried(items, 0, nothing));
		expect(few).toHaveLength(13);
		expect(few).not.toContain('loved');
		expect(few.slice(0, 2)).toContain('mafia');
	});

	it('keeps its order all day and changes it the next', () => {
		const today = ids(fewTried(items, 100 * DAY, nothing));
		expect(ids(fewTried(items, 100 * DAY + DAY / 2, nothing))).toEqual(today);
		expect(ids(fewTried(items, 101 * DAY, nothing))).not.toEqual(today);
	});
});

it('nextOf goes round to the start and never shows one twice', () => {
	expect(nextOf(['a', 'b', 'c'], 2, 2)).toEqual(['c', 'a']);
	expect(nextOf(['a', 'b', 'c'], 0, 5)).toEqual(['a', 'b', 'c']);
	expect(nextOf([], 0, 5)).toEqual([]);
});
