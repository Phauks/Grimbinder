import { describe, expect, it } from 'vitest';
import { MAX_REVIEW, readReview, recommendedShare } from './workshop-reviews.ts';

describe('readReview', () => {
	it('reads a review, trimmed and without hidden characters', () => {
		expect(
			readReview({ recommend: true, text: ' Great\u202e with new players. ', version: 2 })
		).toEqual({ recommend: true, text: 'Great with new players.', version: 2 });
	});

	it.each([
		['nothing', undefined],
		['no verdict', { text: 'Good', version: 1 }],
		['no words', { recommend: true, text: '  ', version: 1 }],
		['too many words', { recommend: true, text: 'a'.repeat(MAX_REVIEW + 1), version: 1 }],
		['no version', { recommend: true, text: 'Good' }],
		['a version that is not one', { recommend: true, text: 'Good', version: 0.5 }]
	])('refuses %s', (_, body) => {
		expect(readReview(body)).toBeUndefined();
	});
});

describe('recommendedShare', () => {
	it('is the share of every review, and nothing with none', () => {
		expect(recommendedShare({ count: 4, recommended: 3, list: [] })).toBe(0.75);
		expect(recommendedShare({ count: 0, recommended: 0, list: [] })).toBeUndefined();
	});
});
