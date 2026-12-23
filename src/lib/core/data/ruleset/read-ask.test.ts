/**
 * The file of a secret word game of questions is read by the checks every game file goes through
 * (`read.ts`), then by those of its own questions and ending: each problem that would leave a
 * table stuck is named by its path.
 */
import { LEADING_QUESTION, MOONWORD } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readAsk } from './read-ask.ts';
import { readGame } from './read.ts';
import { changed } from './read.test-support.ts';

function issues(file: unknown): readonly string[] {
	const read = readAsk(file);
	return read.ok ? [] : read.issues;
}

describe('the file of a secret word game of questions', () => {
	it('reads the bundled games', () => {
		for (const game of [LEADING_QUESTION, MOONWORD]) expect(issues(game)).toEqual([]);
	});

	it('is not a game for the board', () => {
		expect(readGame(LEADING_QUESTION).ok).toBe(false);
	});

	it.each<[string, unknown, Record<string, unknown>, string]>([
		['its header', LEADING_QUESTION, { version: 0 }, 'version: expected a whole number from 1'],
		['a part left out', LEADING_QUESTION, { ending: undefined }, 'ending: missing'],
		['an unknown part', LEADING_QUESTION, { night: {} }, 'night: unknown part'],
		[
			'a table far too large',
			LEADING_QUESTION,
			{ 'setup.max': 1000 },
			'setup.max: no more than 20'
		],
		[
			'more answers than fit on the board',
			MOONWORD,
			{ 'questions.answers.maybe': 100 },
			'questions.answers.maybe: no more than 99'
		],
		[
			'no one who knows the word',
			LEADING_QUESTION,
			{ 'types.1.card': 'none' },
			'types: one must know the word'
		],
		[
			'the rest told the word',
			LEADING_QUESTION,
			{ 'types.0.card': 'word' },
			'types[0].card: the rest don’t know the word'
		],
		[
			'the rest told who is on their side',
			MOONWORD,
			{ 'alignments.0.informed': true },
			'alignments[0].informed: the rest’s side can’t know each other'
		],
		[
			'no one able to answer',
			MOONWORD,
			{ 'types.0.neverAnswers': true },
			'types[0].neverAnswers: someone must be able to answer'
		],
		[
			'a table with no one left for the rest',
			MOONWORD,
			{ 'setup.counts.werewolf': { kind: 'same', count: 3 } },
			'setup.counts: leaves no one for the rest at 4 players'
		],
		[
			'a search for a role it doesn’t have',
			LEADING_QUESTION,
			{ 'ending.found.seek': 'spy' },
			'ending.found.seek: no type “spy”'
		],
		[
			'a search for a role some tables aren’t dealt',
			MOONWORD,
			{ 'setup.counts.werewolf': { kind: 'steps', start: 0, from: 5 } },
			'ending.missed.seek: must be dealt at every table'
		],
		[
			'a role that hunts its own side',
			MOONWORD,
			{ 'ending.found.by': 'seer' },
			'ending.found.seek: must be on another side than whoever names them'
		],
		[
			'a clock on a talk everyone is in',
			LEADING_QUESTION,
			{ 'ending.found.seconds': 15 },
			'ending.found.seconds: only where a role talks it over'
		],
		[
			'a vote on the finder with too few left to point at',
			LEADING_QUESTION,
			{ 'setup.min': 3 },
			'setup.min: must be at least 4 with ending.found.finder'
		],
		[
			'a side that wins with nothing to say',
			LEADING_QUESTION,
			{ 'alignments.0.winLine': undefined },
			'alignments[0].winLine: missing'
		]
	])('names a problem with %s', (_, file, changes, issue) => {
		expect(issues(changed(file, changes))).toContain(issue);
	});
});
