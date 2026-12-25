import { wordRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readWordParts, type WordParts } from '#lib/core/data/ruleset/read-word.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	canAddRole,
	canLeaveOut,
	canVoteOnce,
	canWrite,
	draftParts,
	isNeeded,
	teamsRead,
	teamUsed,
	withCount,
	withFlag,
	withHolds,
	withMaster,
	withNewRole,
	withoutRole,
	withPoint,
	withPoints,
	withRest,
	withRounds,
	withUntil,
	withWinLines,
	withWord
} from './edit.ts';

const partsOf = (id: Parameters<typeof wordRules>[0]) => draftParts(wordRules(id));

const imposter = partsOf('imposter');
const crossed = partsOf('crossed-wires');
const artist = partsOf('sketchy-character');

function problems(game: WordParts): readonly string[] {
	const issues = new Issues();
	readWordParts(game, '', issues);
	return issues.list;
}
const roleOf = (game: WordParts, id: string) => game.types.find((role) => role.id === id)!;
const winning = (game: WordParts) => withWinLines(game, (team) => `${team} win.`);

describe('a draft', () => {
	it.each(['imposter', 'crossed-wires', 'sketchy-character'] as const)('reads %s whole', (id) => {
		const game = partsOf(id);
		expect(problems(game)).toEqual([]);
		expect(draftParts(game)).toEqual(game);
	});

	it('reads as blanks where nothing is written', () => {
		expect(draftParts(undefined).types).toEqual([]);
	});
});

describe('roles', () => {
	it('keeps everyone’s role, and the last one without the word', () => {
		expect(isNeeded(imposter, roleOf(imposter, 'imposter'))).toBe(true);
		expect(isNeeded(crossed, roleOf(crossed, 'operator'))).toBe(true);
		expect(isNeeded(crossed, roleOf(crossed, 'dead-line'))).toBe(false);
	});

	it('takes a new one only while the table votes until a side has won', () => {
		expect(canAddRole(imposter)).toBe(false);
		expect(canAddRole(crossed)).toBe(true);
		const game = withNewRole(crossed, 'Spy');
		expect(roleOf(game, 'spy')).toMatchObject({ card: 'none', alignment: 'crossed-wires' });
		expect(problems(game)).toEqual([]);
	});

	it('always deals one without the word, whoever goes', () => {
		// Only the Dead Line is left, who a host could leave out.
		const game = withoutRole(crossed, 'crossed-wire');
		expect(roleOf(game, 'dead-line').count).toBeUndefined();
		expect(teamUsed(game, 'crossed-wires')).toBe(false);
		expect(problems(winning(game))).toEqual([]);
	});
});

describe('cards', () => {
	it('give the word to one role, and the last one’s card to the one that had it', () => {
		const game = withHolds(crossed, 'crossed-wire', 'word');
		expect(roleOf(game, 'crossed-wire')).toMatchObject({ card: 'word', rest: true });
		expect(roleOf(game, 'crossed-wire').count).toBeUndefined();
		expect(roleOf(game, 'operator')).toMatchObject({
			card: 'near',
			called: 'an Operator',
			count: { least: 1, most: 3, first: 1 }
		});
		expect(roleOf(game, 'operator').rest).toBeUndefined();
		expect(problems(winning(game))).toEqual([]);
	});

	it('take the guess and the first clue with them, and never move from the role that has it', () => {
		const game = withRest(crossed, 'dead-line');
		expect(roleOf(game, 'dead-line').guess).toBeUndefined();
		expect(roleOf(game, 'operator')).toMatchObject({ card: 'none', guess: true, notFirst: true });
		expect(problems(winning(game))).toEqual([]);
		expect(withHolds(crossed, 'operator', 'none')).toBe(crossed);
	});

	it('with a near word leave no one to write it', () => {
		expect(canWrite(artist)).toBe(true);
		const game = withHolds(artist, artist.types.find((role) => !role.rest)!.id, 'near');
		expect(game.word.master).toBeUndefined();
		expect(canWrite(game)).toBe(false);
		expect(problems(game)).toEqual([]);
	});

	it('keep how many are dealt between the fewest and the most', () => {
		const up = withCount(crossed, 'crossed-wire', { least: 4 });
		expect(roleOf(up, 'crossed-wire').count).toEqual({ least: 4, most: 4, first: 4 });
		const down = withCount(up, 'crossed-wire', { most: 1 });
		expect(roleOf(down, 'crossed-wire').count).toBeUndefined();
		expect(canLeaveOut(crossed, 'dead-line')).toBe(true);
		expect(canLeaveOut(crossed, 'crossed-wire')).toBe(false);
	});

	it('say which roles guess the word, and leave a flag out when it is off', () => {
		expect(roleOf(withFlag(crossed, 'dead-line', 'guess', false), 'dead-line')).not.toHaveProperty(
			'guess'
		);
	});
});

describe('the word and the clues', () => {
	it('leave out what isn’t set', () => {
		expect(withWord(imposter, 'grid', undefined).word).not.toHaveProperty('grid');
		expect(withMaster(imposter, 'Writer').word.master).toEqual({ one: 'Writer' });
		expect(withRounds(artist, { most: 1 }).clues).not.toHaveProperty('rounds');
		expect(withRounds(artist, { most: 4 }).clues.rounds?.most).toBe(4);
	});
});

describe('the vote', () => {
	it('is once a round only with one role to find', () => {
		expect(canVoteOnce(crossed)).toBe(false);
		const one = withoutRole(crossed, 'dead-line');
		expect(canVoteOnce(one)).toBe(true);
		const game = withUntil(one, 'once');
		expect(roleOf(game, 'crossed-wire')).not.toHaveProperty('count');
		expect(problems(game)).toEqual([]);
	});

	it('until a side has won drops the points and the writer, and says who won', () => {
		const game = winning(withUntil(artist, 'won'));
		expect(game.vote).toEqual({ until: 'won' });
		expect(game.word.master).toBeUndefined();
		expect(teamsRead(game)).toHaveLength(2);
		expect(problems(game)).toEqual([]);
	});

	it('keeps points, with or without a number that wins', () => {
		const kept = withPoints(withPoints(imposter, false), true);
		expect(problems(kept)).toEqual([]);
		expect(withPoint(kept, 'goal', 7).vote.points?.goal).toBe(7);
		expect(withPoint(kept, 'goal', undefined).vote.points).not.toHaveProperty('goal');
		expect(withPoints(imposter, false).vote).toEqual({ until: 'once' });
	});
});
