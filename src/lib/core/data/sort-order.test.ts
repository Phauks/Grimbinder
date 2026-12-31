import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	SORT_ORDER_PHRASES,
	compareSortOrder,
	sortByStandardOrder,
	sortOrderRank
} from './sort-order.ts';

const data = testGameData();
const ids = (...list: string[]) =>
	sortByStandardOrder(list.map((id) => data.byId.get(id)!)).map((c) => c.id);

describe('sortOrderRank', () => {
	it('takes the longest phrase an ability starts with', () => {
		expect(sortOrderRank('Each night*, choose a player')).toBe(
			SORT_ORDER_PHRASES.indexOf('Each night*')
		);
		expect(sortOrderRank('Each night, choose a player')).toBe(
			SORT_ORDER_PHRASES.indexOf('Each night')
		);
		expect(sortOrderRank('Once, at night: Pick 1 player.')).toBe(
			SORT_ORDER_PHRASES.indexOf('Once, at night')
		);
	});

	it('ranks "Once, during the day" and "The first time" as openings', () => {
		expect(sortOrderRank('Once, during the day: Publicly select 1 player.')).toBe(
			SORT_ORDER_PHRASES.indexOf('Once, during the day')
		);
		expect(sortOrderRank('The first time you are nominated, if')).toBe(
			SORT_ORDER_PHRASES.indexOf('The first time')
		);
	});

	it('matches whole words only, and ranks the rest last', () => {
		expect(sortOrderRank('Your neighbours are something')).toBe(SORT_ORDER_PHRASES.length);
		expect(sortOrderRank('Nominees die.')).toBe(SORT_ORDER_PHRASES.length);
	});
});

describe('compareSortOrder', () => {
	it('puts Townsfolk, Outsiders, Minions and Demons in that order', () => {
		expect(ids('outlaw', 'railroadtycoon', 'hiredhand', 'cardcounter')).toEqual([
			'cardcounter',
			'hiredhand',
			'railroadtycoon',
			'outlaw'
		]);
	});

	const townsfolk = (name: string, ability: string) => ({
		name,
		ability,
		type: 'townsfolk' as const
	});
	const names = (...list: ReturnType<typeof townsfolk>[]) =>
		[...list].sort(compareSortOrder).map((c) => c.name);

	it('orders by opening phrase before length', () => {
		const start = townsfolk('Start', 'You start knowing something rather long about the town.');
		const night = townsfolk('Night', 'Each night, you learn a player.');
		const later = townsfolk('Later', 'Each night*, you learn one.');
		expect(names(later, night, start)).toEqual(['Start', 'Night', 'Later']);
	});

	it('breaks equal lengths by name length, then alphabetically', () => {
		const long = townsfolk('Watchman', 'Each night*, choose a player.');
		const short = townsfolk('Guard', 'Each night*, choose a player.');
		expect(names(long, short)).toEqual(['Guard', 'Watchman']);
		const same = { type: 'townsfolk' as const, ability: 'You x.' };
		expect(compareSortOrder({ ...same, name: 'Bbb' }, { ...same, name: 'Aaa' })).toBeGreaterThan(0);
	});

	it('sorts every character of the main game without error, by type first', () => {
		const sorted = sortByStandardOrder(data.characters);
		expect(sorted).toHaveLength(data.characters.length);
		const types = sorted.map((c) => c.type);
		expect(types.indexOf('outsider')).toBeGreaterThan(types.lastIndexOf('townsfolk'));
	});
});
