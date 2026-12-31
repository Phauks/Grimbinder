import { describe, expect, it } from 'vitest';
import { matching, type Result } from './results.ts';

const result = (name: string, where = 'Here', words?: string): Result => ({
	id: `${name}:${where}`,
	icon: 'search',
	name,
	where,
	words
});
const names = (all: Result[], query: string) => matching(all, query).map((r) => r.name);

describe('matching', () => {
	const all = [
		result('Blur my background'),
		result('Theme', 'Settings', 'Colours and the table background'),
		result('Background Builder'),
		result('Café night')
	];

	it('puts names that start with the words first, then other names, then other words', () => {
		expect(names(all, 'background')).toEqual(['Background Builder', 'Blur my background', 'Theme']);
	});

	it('needs every word, in any order, and ignores case and accents', () => {
		expect(names(all, 'BUILDER back')).toEqual(['Background Builder']);
		expect(names(all, 'cafe')).toEqual(['Café night']);
		expect(names(all, 'background night')).toEqual([]);
	});

	it('finds nothing for an empty query', () => {
		expect(names(all, '  ')).toEqual([]);
	});

	it('lists the same name in the same place once', () => {
		const twice = [result('Sound', 'Theme'), result('Sound', 'Theme'), result('Sound', 'Game')];
		expect(matching(twice, 'sound').map((r) => r.where)).toEqual(['Theme', 'Game']);
	});
});
