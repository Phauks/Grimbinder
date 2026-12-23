/**
 * A secret word game's file is read by the checks every game file goes through (`read.ts`), then
 * by those of its own word, clues and vote: each problem that would leave a table stuck is named
 * by its path.
 */
import { describe, expect, it } from 'vitest';
import fakeArtist from './fake-artist.json' with { type: 'json' };
import imposter from './imposter.json' with { type: 'json' };
import { readWord } from './read-word.ts';
import { readGame } from './read.ts';
import undercover from './undercover.json' with { type: 'json' };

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
	const read = readWord(file);
	return read.ok ? [] : read.issues;
}

describe('a secret word game file', () => {
	it('reads the bundled games', () => {
		for (const game of [imposter, undercover, fakeArtist]) expect(issues(game)).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(imposter).ok).toBe(false);
	});

	it.each<[string, unknown, Record<string, unknown>, string]>([
		['its header', imposter, { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', imposter, { vote: undefined }, 'vote: missing'],
		['an unknown part', imposter, { night: {} }, 'night: unknown part'],
		['a table far too large', imposter, { 'setup.max': 1000 }, 'setup.max: no more than 20'],
		['a grid far too large', imposter, { 'word.grid': 100 }, 'word.grid: no more than 25'],
		['a table with no vote', imposter, { 'setup.min': 2 }, 'setup.min: must be at least 3'],
		[
			'no one who knows the word',
			imposter,
			{ 'types.0.rest': undefined },
			'types: exactly one must be the rest'
		],
		[
			'two roles for one vote to find',
			fakeArtist,
			{
				'types.2': { id: 'critic', one: 'Critic', many: 'Critics', alignment: 'fake', card: 'none' }
			},
			'types: one vote finds one role, so only one beside the rest'
		],
		[
			'more than one player for one vote to find',
			imposter,
			{ 'types.1.count': { least: 1, most: 3, first: 1 } },
			'types[1].count: one vote finds one player'
		],
		[
			'a second role with the word',
			imposter,
			{ 'types.1.card': 'word' },
			'types[1].card: only the rest hold the word'
		],
		[
			'a count that starts outside its own limits',
			undercover,
			{ 'types.2.count.first': 2 },
			'types[2].count.first: must be from least to most'
		],
		[
			'a count below none',
			undercover,
			{ 'types.2.count.least': -1 },
			'types[2].count.least: must be at least 0'
		],
		[
			'every other role the host’s to leave out',
			undercover,
			{ 'types.1.count.least': 0 },
			'types: one beside the rest must always be dealt'
		],
		[
			'more clues to start with than the most',
			imposter,
			{ 'clues.rounds.first': 4 },
			'clues.rounds.first: more than the most'
		],
		[
			'a near word for a player who writes only one',
			fakeArtist,
			{ 'types.1.card': 'near' },
			'word.master: writes one word, so no role may hold a near one'
		],
		[
			'points when votes go on until a side has won',
			undercover,
			{ 'vote.points': { escaped: 1, guessed: 1, caught: 1 } },
			'vote.points: only with one vote'
		],
		[
			'a side that wins with nothing to say',
			undercover,
			{ 'alignments.0.winLine': undefined },
			'alignments[0].winLine: missing'
		]
	])('names a problem with %s', (_, file, changes, issue) => {
		expect(issues(changed(file, changes))).toContain(issue);
	});
});
