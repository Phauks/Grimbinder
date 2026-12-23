/**
 * The file of a secret word game of places is read by the checks every game file goes through
 * (`read.ts`), then by those of its own places and points: each problem that would leave a table
 * stuck is named by its path.
 */
import { OUT_OF_PLACE } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readPlace } from './read-place.ts';
import { readGame } from './read.ts';
import { changed } from './read.test-support.ts';

function issues(changes: Record<string, unknown> = {}): readonly string[] {
	const read = readPlace(changed(OUT_OF_PLACE, changes));
	return read.ok ? [] : read.issues;
}

describe('the file of a secret word game of places', () => {
	it('reads the bundled game', () => {
		expect(issues()).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(OUT_OF_PLACE).ok).toBe(false);
	});

	it('takes a place with no roles', () => {
		expect(issues({ 'places.0.roles': undefined })).toEqual([]);
	});

	it.each<[string, Record<string, unknown>, string]>([
		['its header', { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', { points: undefined }, 'points: missing'],
		['an unknown part', { night: {} }, 'night: unknown part'],
		['a table far too large', { 'setup.max': 1000 }, 'setup.max: no more than 20'],
		['a table too small to accuse anyone', { 'setup.min': 2 }, 'setup.min: must be at least 3'],
		[
			'two roles on one side',
			{ 'types.1.alignment': 'players' },
			'types[1].alignment: must be another side than the other role’s'
		],
		[
			'no one who knows the place',
			{ 'types.0.rest': undefined },
			'types: exactly two, one of them the rest'
		],
		[
			'a setup sheet',
			{
				setup: {
					min: 3,
					max: 3,
					counts: { player: { kind: 'rest' }, stranger: { kind: 'same', count: 1 } }
				}
			},
			'setup.counts: must be left out: one player doesn’t know the place at every table'
		],
		['one place alone', { places: [{ name: 'Lighthouse' }] }, 'places: must have at least 2'],
		[
			'two places of one name',
			{ 'places.1.name': 'lighthouse ' },
			'places[1].name: another place has this name'
		],
		['a place with no name', { 'places.1.name': ' ' }, 'places[1].name: must not be empty'],
		['a place’s empty roles', { 'places.0.roles': [] }, 'places[0].roles: must each have a name'],
		['points below nothing', { 'points.named': -4 }, 'points.named: must be at least 0']
	])('names a problem with %s', (_, changes, issue) => {
		expect(issues(changes)).toContain(issue);
	});
});
