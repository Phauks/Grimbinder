import { describe, expect, it } from 'vitest';
import { pagePlaces } from './page-places.ts';

describe('page numbers', () => {
	it.each([
		[1, 1, '1'],
		[3, 7, '1 2 3 4 5 6 7'],
		[1, 48, '1 2 3 4 5 gap 48'],
		[4, 48, '1 2 3 4 5 gap 48'],
		[5, 48, '1 gap 4 5 6 gap 48'],
		[44, 48, '1 gap 43 44 45 gap 48'],
		[45, 48, '1 gap 44 45 46 47 48'],
		[48, 48, '1 gap 44 45 46 47 48']
	])('on page %i of %i are %s', (page, pages, row) => {
		expect(pagePlaces(page, pages).join(' ')).toBe(row);
	});

	it('always has the page itself, in as many places', () => {
		for (let page = 1; page <= 20; page++) {
			expect(pagePlaces(page, 20)).toContain(page);
			expect(pagePlaces(page, 20)).toHaveLength(7);
		}
	});
});
