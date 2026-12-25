/**
 * The file of a game of two rooms is read by the checks every game file goes through
 * (`read.ts`), then by those of its own parts: each problem that would leave a table stuck is
 * named by its path.
 */
import { TWO_CABINS } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readRooms } from './read-rooms.ts';
import { readGame } from './read.ts';
import { changed } from './read.test-support.ts';

function issues(changes: Record<string, unknown> = {}): readonly string[] {
	const read = readRooms(changed(TWO_CABINS, changes));
	return read.ok ? [] : read.issues;
}

describe('the file of a game of two rooms', () => {
	it('reads the bundled game', () => {
		expect(issues()).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(TWO_CABINS).ok).toBe(false);
	});

	it.each<[string, Record<string, unknown>, string]>([
		['its header', { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', { rooms: undefined }, 'rooms: missing'],
		['an unknown part', { night: {} }, 'night: unknown part'],
		['a table far too large', { 'setup.max': 1000 }, 'setup.max: no more than 30'],
		['a table too small for two sides', { 'setup.min': 3 }, 'setup.min: must be at least 4'],
		['a side called none', { 'alignments.2.id': 'none' }, 'alignments[2].id: “none” is no side'],
		[
			'a side with no line',
			{ 'alignments.0.winLine': undefined },
			'alignments[0].winLine: missing'
		],
		['no such card to meet', { 'rooms.meet.seek': 'x' }, 'rooms.meet.seek: no type “x”'],
		[
			'both who decide it on one side',
			{ 'types.1.alignment': 'blue' },
			'rooms.meet: the two must be on different sides'
		],
		[
			'no card for the rest of a side',
			{ 'types.3.dealt': undefined },
			'types: exactly one of “red” must be dealt to the rest'
		],
		[
			'no card for a player over',
			{ 'types.4.dealt': undefined },
			'types: exactly one must be dealt when the rest don’t come out even'
		],
		['a card with no way to win', { 'types.5.wins': undefined }, 'types[5].wins: missing'],
		[
			'a side’s card with its own way',
			{ 'types.2.wins': { predicts: true } },
			'types[2].wins: it wins with its side'
		],
		[
			'a card that needs one not always dealt',
			{ 'types.5.wins': { with: 'challenger' } },
			'types[5].wins.with: must be one of the two who decide the game'
		],
		['no rounds', { 'rooms.plans': [] }, 'rooms.plans: must hold at least one'],
		[
			'a first plan some tables can’t play',
			{ 'rooms.plans.0.from': 11 },
			'rooms.plans[0].from: the first is for any number of players'
		],
		[
			'two plans as long',
			{ 'rooms.plans.1': TWO_CABINS.rooms.plans[0] },
			'rooms.plans[1].seconds: another has as many rounds already'
		],
		[
			'a round over at once',
			{ 'rooms.plans.0.seconds.0': 0 },
			'rooms.plans[0].seconds[0]: from 10 to 3600'
		],
		[
			'no row for the smallest table',
			{ 'rooms.plans.0.hostages.0.from': 8 },
			'rooms.plans[0].hostages: no row for 6 players'
		],
		[
			'rows out of order',
			{ 'rooms.plans.0.hostages.2.from': 11 },
			'rooms.plans[0].hostages[2].from: must be more than the row before'
		],
		[
			'a row short of a round',
			{ 'rooms.plans.0.hostages.0.each': [1, 1] },
			'rooms.plans[0].hostages[0].each: must have one for each round'
		],
		[
			'a round with no hostages',
			{ 'rooms.plans.0.hostages.0.each': [1, 0, 1] },
			'rooms.plans[0].hostages[0].each: whole numbers from 1'
		]
	])('names a problem with %s', (_, changes, issue) => {
		expect(issues(changes)).toContain(issue);
	});
});
