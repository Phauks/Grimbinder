/**
 * A one night game's file is read by the checks every game file goes through (`read.ts`), then by
 * those of its own night, vote and ways to win: each problem that would leave a table stuck is
 * named by its path.
 */
import { describe, expect, it } from 'vitest';
import cheeseThief from './cheese-thief.json' with { type: 'json' };
import oneNight from './one-night.json' with { type: 'json' };
import { readNight } from './read-night.ts';
import { readGame } from './read.ts';

type Json = Record<string, unknown>;

/** `file` with the value at each dotted path replaced, or taken out when undefined. */
function changed(file: unknown, changes: Record<string, unknown>): Json {
	const copy = structuredClone(file) as Json;
	for (const [path, value] of Object.entries(changes)) {
		const keys = path.split('.');
		const last = keys.pop()!;
		const at = keys.reduce((node, key) => node[key] as Json, copy);
		if (value === undefined) delete at[last];
		else at[last] = value;
	}
	return copy;
}

function issues(file: unknown): readonly string[] {
	const read = readNight(file);
	return read.ok ? [] : read.issues;
}

describe('a one night game file', () => {
	it('reads the bundled games', () => {
		expect(issues(oneNight)).toEqual([]);
		expect(issues(cheeseThief)).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(oneNight).ok).toBe(false);
	});

	it.each<[string, unknown, Record<string, unknown>, string]>([
		['its header', oneNight, { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', oneNight, { vote: undefined }, 'vote: missing'],
		['an unknown part', oneNight, { election: {} }, 'election: unknown part'],
		['a table far too large', oneNight, { 'setup.max': 1000 }, 'setup.max: no more than 20'],
		['a table with no vote', oneNight, { 'setup.min': 2 }, 'setup.min: must be at least 3'],
		[
			'a side with no way to win',
			oneNight,
			{ 'alignments.0.wins': undefined },
			'alignments[0].wins: no way to win'
		],
		[
			'a side that wins with nothing to say',
			oneNight,
			{ 'alignments.0.winLine': undefined },
			'alignments[0].winLine: missing'
		],
		[
			'a role a win asks about',
			oneNight,
			{ 'alignments.0.wins.0.0': { dies: 'vampire' } },
			'alignments[0].wins[0][0].dies: no type “vampire”'
		],
		['no night', oneNight, { night: {} }, 'night: must set cards or dice, and not both'],
		[
			'too few cards for the largest table',
			oneNight,
			{ 'setup.max': 20 },
			'types: 16 cards, too few for 20 players and the centre'
		],
		[
			'a role that wakes twice',
			oneNight,
			{ 'night.cards.wakes.2.role': 'werewolf' },
			'night.cards.wakes[2].role: wakes twice'
		],
		[
			'a copy after others have acted',
			oneNight,
			{ 'night.cards.wakes.8': { role: 'insomniac', copies: true } },
			'night.cards.wakes[8].copies: must be the first to wake'
		],
		[
			'a look at more cards than there are',
			oneNight,
			{ 'night.cards.wakes.4.look.centre': 4 },
			'night.cards.wakes[4].look.centre: more than the centre has'
		],
		[
			'a taker dealt twice',
			cheeseThief,
			{ 'setup.counts.5': { thief: 2, sleepyhead: 3 } },
			'setup.counts.5.thief: must be 1'
		],
		[
			'an optional role with no one to replace',
			cheeseThief,
			{ 'types.2.optional.instead': 'thief' },
			'types[2].optional: the taker is always dealt'
		],
		[
			'more followers than players',
			cheeseThief,
			{ 'night.dice.followers.at.5.count': 5 },
			'night.dice.followers.at.5.count: more than the other players'
		]
	])('names a problem with %s', (_, file, changes, issue) => {
		expect(issues(changed(file, changes))).toContain(issue);
	});
});
