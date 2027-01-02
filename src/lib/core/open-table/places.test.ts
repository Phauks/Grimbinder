import { describe, expect, it } from 'vitest';
import { placeOf, seated, type Seating } from './places.ts';

const empty: Seating = {
	middle: { x: 80, y: 50 },
	places: [
		{ x: 80, y: 90 },
		{ x: 80, y: 10 }
	]
};
const here = () => true;

describe('the places at a table', () => {
	it('are given out in order, one to each person', () => {
		const one = seated(empty, 'ann', here)!;
		const two = seated(one, 'bo', here)!;
		expect(two.places.map(({ who }) => who)).toEqual(['ann', 'bo']);
		expect(two.places[1]).toMatchObject({ x: 80, y: 10 });
		expect([placeOf(two, 'bo'), placeOf(two, 'cat'), placeOf(undefined, 'bo')]).toEqual([
			1, -1, -1
		]);
		expect(seated(two, 'bo', here)).toBeUndefined();
	});

	it('pass to someone new only when nobody else is free and their own has gone', () => {
		const full = seated(seated(empty, 'ann', here), 'bo', here)!;
		expect(seated(full, 'cat', here)).toBeUndefined();
		const now = seated(full, 'cat', (who) => who !== 'ann');
		expect(now?.places.map(({ who }) => who)).toEqual(['cat', 'bo']);
		expect(seated(undefined, 'ann', here)).toBeUndefined();
	});
});
