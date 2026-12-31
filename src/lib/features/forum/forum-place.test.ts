import { describe, expect, it } from 'vitest';
import { placeHash, readPlace, type ListPlace } from './forum-place.ts';

describe('the forum list’s address', () => {
	it.each<[ListPlace, string]>([
		[{ page: 1 }, ''],
		[{ page: 5 }, '#page=5'],
		[{ board: 'rulings', game: 'mafia', page: 2 }, '#board=rulings&game=mafia&page=2'],
		[{ board: 'requests', status: 'done', page: 1 }, '#board=requests&status=done'],
		[{ mine: true, page: 1 }, '#board=mine'],
		[{ hidden: true, page: 1 }, '#board=hidden'],
		[{ search: 'who & when?', page: 1 }, '#find=who+%26+when%3F']
	])('says %j and reads it back', (place, hash) => {
		expect(placeHash(place)).toBe(hash);
		expect(readPlace(hash)).toEqual(place);
	});

	it('leaves out what it can’t read', () => {
		expect(readPlace('#board=nowhere&status=lost&page=-3&x=1')).toEqual({ page: 1 });
		expect(readPlace('#page=two')).toEqual({ page: 1 });
	});
});
