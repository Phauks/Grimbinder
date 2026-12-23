/**
 * The file of a quick guessing game is read by the checks every game file goes through
 * (`read.ts`), then by those of its own parts: each problem that would leave a table stuck is
 * named by its path.
 */
import { describe, expect, it } from 'vitest';
import headsUp from './heads-up.json' with { type: 'json' };
import { readQuick } from './read-quick.ts';
import { readGame } from './read.ts';
import { changed } from './read.test-support.ts';

function issues(changes: Record<string, unknown> = {}): readonly string[] {
	const read = readQuick(changed(headsUp, changes));
	return read.ok ? [] : read.issues;
}

describe('the file of a quick guessing game', () => {
	it('reads the bundled game', () => {
		expect(issues()).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(headsUp).ok).toBe(false);
	});

	it.each<[string, Record<string, unknown>, string]>([
		['its header', { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', { turns: undefined }, 'turns: missing'],
		['an unknown part', { types: [] }, 'types: unknown part'],
		['a table far too large', { 'setup.max': 1000 }, 'setup.max: no more than 20'],
		['no one to give the clues', { 'setup.min': 1 }, 'setup.min: must be at least 2'],
		[
			'a setup sheet',
			{ setup: { kind: 'table', min: 2, max: 2, counts: { 2: {} } } },
			'setup.kind: must be free: no one is dealt a role'
		],
		[
			'no time to guess',
			{ 'turns.seconds': 0 },
			'turns.seconds: expected a whole number above 0, got 0'
		],
		['far too long a turn', { 'turns.seconds': 9999 }, 'turns.seconds: no more than 5940']
	])('names a problem with %s', (_, changes, issue) => {
		expect(issues(changes)).toContain(issue);
	});
});
