/**
 * The file of a game of made-up answers is read by the checks every game file goes through
 * (`read.ts`), then by those of its own parts: each problem that would leave a table stuck is
 * named by its path.
 */
import { FOOLS_GOLD } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readBluff } from './read-bluff.ts';
import { readGame } from './read.ts';
import { changed } from './read.test-support.ts';

function issues(changes: Record<string, unknown> = {}): readonly string[] {
	const read = readBluff(changed(FOOLS_GOLD, changes));
	return read.ok ? [] : read.issues;
}

describe('the file of a game of made-up answers', () => {
	it('reads the bundled game', () => {
		expect(issues()).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(FOOLS_GOLD).ok).toBe(false);
	});

	it.each<[string, Record<string, unknown>, string]>([
		['its header', { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', { points: undefined }, 'points: missing'],
		['an unknown part', { night: {} }, 'night: unknown part'],
		['a table far too large', { 'setup.max': 1000 }, 'setup.max: no more than 20'],
		['a table with no answer to find', { 'setup.min': 2 }, 'setup.min: must be at least 3'],
		['no rest', { 'types.1.rest': undefined }, 'types: exactly two, one of them the rest'],
		[
			'a setup sheet',
			{
				setup: {
					min: 4,
					max: 4,
					counts: { 'real-gold': { kind: 'same', count: 1 }, 'fools-gold': { kind: 'rest' } }
				}
			},
			'setup.counts: must be left out: one player has the true answer at every table'
		],
		['far too many turns', { 'turns.most': 50 }, 'turns.most: no more than 10'],
		['more turns than the most', { 'turns.first': 4 }, 'turns.first: no more than turns.most'],
		[
			'more turns than the most at a small table',
			{ 'turns.small.first': 4 },
			'turns.small.first: no more than turns.most'
		],
		['points below nothing', { 'points.away': -1 }, 'points.away: must be at least 0'],
		['far too many points', { 'points.all': 100 }, 'points.all: no more than 99']
	])('names a problem with %s', (_, changes, issue) => {
		expect(issues(changes)).toContain(issue);
	});
});
