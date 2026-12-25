/**
 * A one night game's file is read by the checks every game file goes through (`read.ts`), then by
 * those of its own night, vote and ways to win: each problem that would leave a table stuck is
 * named by its path.
 */
import { BEFORE_SUNUP, PIE_THIEF } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import { readNight } from './read-night.ts';
import { changed } from './read.test-support.ts';
import { readGame } from './read.ts';

function issues(file: unknown): readonly string[] {
	const read = readNight(file);
	return read.ok ? [] : read.issues;
}

describe('a one night game file', () => {
	it('reads the bundled games', () => {
		expect(issues(BEFORE_SUNUP)).toEqual([]);
		expect(issues(PIE_THIEF)).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(BEFORE_SUNUP).ok).toBe(false);
	});

	it.each<[string, unknown, Record<string, unknown>, string]>([
		['its header', BEFORE_SUNUP, { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', BEFORE_SUNUP, { vote: undefined }, 'vote: missing'],
		['an unknown part', BEFORE_SUNUP, { election: {} }, 'election: unknown part'],
		['a table far too large', BEFORE_SUNUP, { 'setup.max': 1000 }, 'setup.max: no more than 20'],
		[
			'a picture’s colour',
			BEFORE_SUNUP,
			{ 'types.0.imageColour': { colour: 'reddish' } },
			`types[0].imageColour.colour: expected "team" or a colour such as "${ICON_COLOURS.blue}"`
		],
		['a table with no vote', BEFORE_SUNUP, { 'setup.min': 2 }, 'setup.min: must be at least 3'],
		[
			'a side with no way to win',
			BEFORE_SUNUP,
			{ 'alignments.0.wins': undefined },
			'alignments[0].wins: no way to win'
		],
		[
			'a side that wins with nothing to say',
			BEFORE_SUNUP,
			{ 'alignments.0.winLine': undefined },
			'alignments[0].winLine: missing'
		],
		[
			'a role a win asks about',
			BEFORE_SUNUP,
			{ 'alignments.0.wins.0.0': { dies: 'vampire' } },
			'alignments[0].wins[0][0].dies: no type “vampire”'
		],
		['no night', BEFORE_SUNUP, { night: {} }, 'night: must set cards or dice, and not both'],
		[
			'too few cards for the largest table',
			BEFORE_SUNUP,
			{ 'setup.max': 20 },
			'types: 16 cards, too few for 20 players and the centre'
		],
		[
			'a role that wakes twice',
			BEFORE_SUNUP,
			{ 'night.cards.wakes.2.role': 'outlaw' },
			'night.cards.wakes[2].role: wakes twice'
		],
		[
			'a copy after others have acted',
			BEFORE_SUNUP,
			{ 'night.cards.wakes.8': { role: 'night-owl', copies: true } },
			'night.cards.wakes[8].copies: must be the first to wake'
		],
		[
			'a look at more cards than there are',
			BEFORE_SUNUP,
			{ 'night.cards.wakes.4.look.centre': 4 },
			'night.cards.wakes[4].look.centre: more than the centre has'
		],
		[
			'a taker dealt twice',
			PIE_THIEF,
			{ 'setup.counts.thief.count': 2 },
			'setup.counts.thief: must be 1 at every table'
		],
		[
			'an optional role with no one to replace',
			PIE_THIEF,
			{ 'types.2.optional.instead': 'thief' },
			'types[2].optional: the taker is always dealt'
		],
		[
			'more followers than players',
			PIE_THIEF,
			{ 'night.dice.followers.at.5.count': 5 },
			'night.dice.followers.at.5.count: more than the other players'
		]
	])('names a problem with %s', (_, file, changes, issue) => {
		expect(issues(changed(file, changes))).toContain(issue);
	});
});
