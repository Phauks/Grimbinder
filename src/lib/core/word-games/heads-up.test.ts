/**
 * Heads Up! as its App Store page (https://apps.apple.com/us/app/id623592465) tells it: guess
 * the word from the others' clues before the clock runs out, each word got or passed. The
 * points, the rounds and going over the words are our own.
 */
import { describe, expect, it } from 'vitest';
import {
	category,
	countOf,
	endTurn,
	leaders,
	markWord,
	nextRound,
	nextTurn,
	readHeadsUp,
	remarkWord,
	setupProblem,
	startHeadsUp,
	startTurn,
	type HeadsUpGame,
	type HeadsUpSetup
} from './heads-up.ts';
import { OWN_WORDS } from './table.ts';

const setup: HeadsUpSetup = { players: ['Alex', 'Bea'], seconds: 60, list: 'movies' };
const own = (...ownWords: string[]) => ({ ...setup, list: OWN_WORDS, ownWords });
const first = () => 0;
/** Plays the turn up: marks each word in order, then time runs out. */
const played = (game: HeadsUpGame, ...marks: boolean[]) =>
	endTurn(marks.reduce((g, got) => markWord(g, got, 1000, first), startTurn(game, 0, first)));

describe('Heads Up!', () => {
	it('starts with two players or more, a clock and words', () => {
		expect(setupProblem(setup)).toBeUndefined();
		expect(setupProblem({ ...setup, players: ['Alex'] })).toBe('players');
		expect(setupProblem({ ...setup, players: ['Alex', 'alex'] })).toBe('names');
		expect(setupProblem({ ...setup, seconds: 0 })).toBe('clock');
		expect(setupProblem({ ...setup, list: 'nope' })).toBe('list');
		expect(setupProblem(own(' '))).toBe('words');
		expect(() => startHeadsUp({ ...setup, seconds: 0 })).toThrow('clock');
		expect(category(startHeadsUp(setup))).toBe('Movies');
		expect(category(startHeadsUp(own('Moon')))).toBeUndefined();
	});

	it('shows no word until the guesser is ready, then a new one after each', () => {
		const ready = startHeadsUp(own('Moon', 'Sun', 'Star'));
		expect(ready.turn).toMatchObject({ seat: 0, phase: 'ready', clock: { left: 60_000 } });
		expect(ready.turn.word).toBeUndefined();
		const one = startTurn(ready, 500, first);
		expect(one.turn).toMatchObject({ word: 'Moon', clock: { left: 60_000, since: 500 } });
		const two = markWord(one, true, 1000, first);
		expect(two.turn).toMatchObject({ word: 'Sun', words: [{ word: 'Moon', got: true }] });
		// Starting again changes nothing.
		expect(startTurn(two, 9000, first)).toBe(two);
	});

	it('counts the word on the buzzer as passed, until someone says it was got', () => {
		const over = played(startHeadsUp(own('Moon', 'Sun', 'Star')), true, false);
		expect(over.turn.phase).toBe('review');
		expect(over.turn.words.map((w) => w.got)).toEqual([true, false, false]);
		const marked = remarkWord(over, 2);
		expect(countOf(marked.turn.words, true)).toBe(2);
		expect(nextTurn(marked).points).toEqual([2, 0]);
		expect(remarkWord(over, 9)).toBe(over);
	});

	it('takes no mark once time has run out', () => {
		const game = startTurn(startHeadsUp(setup), 0, first);
		const late = markWord(game, true, 60_000, first);
		expect(late.turn.phase).toBe('review');
		expect(countOf(late.turn.words, true)).toBe(0);
	});

	it('ends a turn when its words run out, and brings them back for the next', () => {
		const game = startTurn(startHeadsUp(own('Moon', 'Sun')), 0, first);
		const over = markWord(markWord(game, true, 1, first), true, 2, first);
		expect(over.turn).toMatchObject({ phase: 'review' });
		expect(over.turn.words).toHaveLength(2);
		expect(startTurn(nextTurn(over), 3, first).turn.word).toBe('Moon');
	});

	it('goes once round the table, then says who leads, and keeps the points for another round', () => {
		const words = own('Moon', 'Sun', 'Star', 'Comet', 'Cloud');
		const bea = nextTurn(played(startHeadsUp(words), true));
		expect(bea.turn).toMatchObject({ seat: 1, phase: 'ready', words: [] });
		const done = nextTurn(played(bea, true));
		expect(done.turn.phase).toBe('done');
		expect(done).toMatchObject({ points: [1, 1], added: [1, 1] });
		expect(leaders(done)).toEqual([0, 1]);
		expect(nextTurn(done)).toBe(done);
		const again = nextRound(done);
		expect(again).toMatchObject({ points: [1, 1], added: [0, 0] });
		expect(again.turn).toMatchObject({ seat: 0, phase: 'ready' });
		expect(leaders(startHeadsUp(words))).toEqual([]);
	});

	it('reads back only a game of its own format', () => {
		const game = startHeadsUp(setup);
		expect(readHeadsUp(JSON.parse(JSON.stringify(game)))).toEqual(game);
		expect(readHeadsUp({ ...game, format: 0 })).toBeUndefined();
		expect(readHeadsUp(null)).toBeUndefined();
	});
});
