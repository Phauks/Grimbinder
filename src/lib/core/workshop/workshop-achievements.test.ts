import { describe, expect, it } from 'vitest';
import { rarity, readCountRequest, shareOf } from './workshop-achievements.ts';

describe('shareOf', () => {
	it.each([
		[5, 9, undefined],
		[0, 10, { percent: 5, end: 'under' }],
		[10, 10, { percent: 95, end: 'over' }],
		[3, 10, { percent: 30 }],
		// 38 of 99 is 38.4%: in steps of 5% until 100 people share theirs.
		[38, 99, { percent: 40 }],
		[38, 100, { percent: 38 }],
		[1, 500, { percent: 1, end: 'under' }],
		[499, 500, { percent: 99, end: 'over' }]
	])('%i of %i', (have, people, share) => {
		expect(shareOf(have, people)).toEqual(share);
	});

	it('puts the ends at the ends when sorted by rarity', () => {
		const shares = [shareOf(10, 10), shareOf(5, 100), shareOf(0, 10), shareOf(1, 20)];
		expect(shares.map((share) => share && rarity(share))).toEqual([100, 5, 0, 5]);
	});
});

describe('readCountRequest', () => {
	it('keeps each achievement once, in one order', () => {
		const sets = { abcdefghij: ['b', 'a', 'b'] };
		expect(readCountRequest({ count: 'start', sets, name: 'x' })).toEqual({
			count: 'start',
			sets: { abcdefghij: ['a', 'b'] }
		});
		expect(readCountRequest({ count: 'stop', sets })).toEqual({ count: 'stop' });
	});
});
