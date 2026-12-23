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
import { WORD_GAMES } from './rules.ts';

const partsOf = (id: string) => draftParts(wordRules(id));

const imposter = partsOf('imposter');
const undercover = partsOf('undercover');
const artist = partsOf('fake-artist');

function problems(game: WordParts): readonly string[] {
	const issues = new Issues();
	readWordParts(game, '', issues);
	return issues.list;
}
const roleOf = (game: WordParts, id: string) => game.types.find((role) => role.id === id)!;
const winning = (game: WordParts) => withWinLines(game, (team) => `${team} win.`);

describe('a draft', () => {
	it.each(WORD_GAMES.map(({ id }) => id))('reads %s whole', (id) => {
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
		expect(isNeeded(undercover, roleOf(undercover, 'civilian'))).toBe(true);
		expect(isNeeded(undercover, roleOf(undercover, 'mr-white'))).toBe(false);
	});

	it('takes a new one only while the table votes until a side has won', () => {
		expect(canAddRole(imposter)).toBe(false);
		expect(canAddRole(undercover)).toBe(true);
		const game = withNewRole(undercover, 'Spy');
		expect(roleOf(game, 'spy')).toMatchObject({ card: 'none', alignment: 'undercover' });
		expect(problems(game)).toEqual([]);
	});

	it('always deals one without the word, whoever goes', () => {
		// Only Mr. White is left, who a host could leave out.
		const game = withoutRole(undercover, 'undercover');
		expect(roleOf(game, 'mr-white').count).toBeUndefined();
		expect(teamUsed(game, 'undercover')).toBe(false);
		expect(problems(winning(game))).toEqual([]);
	});
});

describe('cards', () => {
	it('give the word to one role, and the last one’s card to the one that had it', () => {
		const game = withHolds(undercover, 'undercover', 'word');
		expect(roleOf(game, 'undercover')).toMatchObject({ card: 'word', rest: true });
		expect(roleOf(game, 'undercover').count).toBeUndefined();
		expect(roleOf(game, 'civilian')).toMatchObject({
			card: 'near',
			called: 'a Civilian',
			count: { least: 1, most: 3, first: 1 }
		});
		expect(roleOf(game, 'civilian').rest).toBeUndefined();
		expect(problems(winning(game))).toEqual([]);
	});

	it('take the guess and the first clue with them, and never move from the role that has it', () => {
		const game = withRest(undercover, 'mr-white');
		expect(roleOf(game, 'mr-white').guess).toBeUndefined();
		expect(roleOf(game, 'civilian')).toMatchObject({ card: 'none', guess: true, notFirst: true });
		expect(problems(winning(game))).toEqual([]);
		expect(withHolds(undercover, 'civilian', 'none')).toBe(undercover);
	});

	it('with a near word leave no one to write it', () => {
		expect(canWrite(artist)).toBe(true);
		const game = withHolds(artist, artist.types.find((role) => !role.rest)!.id, 'near');
		expect(game.word.master).toBeUndefined();
		expect(canWrite(game)).toBe(false);
		expect(problems(game)).toEqual([]);
	});

	it('keep how many are dealt between the fewest and the most', () => {
		const up = withCount(undercover, 'undercover', { least: 4 });
		expect(roleOf(up, 'undercover').count).toEqual({ least: 4, most: 4, first: 4 });
		const down = withCount(up, 'undercover', { most: 1 });
		expect(roleOf(down, 'undercover').count).toBeUndefined();
		expect(canLeaveOut(undercover, 'mr-white')).toBe(true);
		expect(canLeaveOut(undercover, 'undercover')).toBe(false);
	});

	it('say which roles guess the word, and leave a flag out when it is off', () => {
		expect(roleOf(withFlag(undercover, 'mr-white', 'guess', false), 'mr-white')).not.toHaveProperty(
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
		expect(canVoteOnce(undercover)).toBe(false);
		const one = withoutRole(undercover, 'mr-white');
		expect(canVoteOnce(one)).toBe(true);
		const game = withUntil(one, 'once');
		expect(roleOf(game, 'undercover')).not.toHaveProperty('count');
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
