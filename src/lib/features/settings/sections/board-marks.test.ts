import { describe, expect, it } from 'vitest';
import { NO_FEATURES } from '#lib/core/data/ruleset/features.ts';
import { BOARD_MARKS, marksOf } from './board-marks.ts';

describe('the marks a game draws', () => {
	it('are every one in a game with it all, and none on a table of pieces', () => {
		const all = new Set([
			'storyteller',
			'characters',
			'night',
			'death',
			'vote',
			'nominations',
			'ghostVote'
		] as const);
		expect(marksOf(all)).toEqual(BOARD_MARKS);
		expect(marksOf(NO_FEATURES)).toEqual([]);
	});

	it('leave out the vote and nominations where a game has neither', () => {
		const marks = marksOf(new Set(['storyteller', 'characters', 'death'] as const));
		expect(marks).toContain('dead');
		for (const mark of ['vote', 'exile', 'nominator', 'nominated', 'ghostVote', 'night'] as const)
			expect(marks).not.toContain(mark);
	});
});
