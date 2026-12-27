/**
 * A quick guessing game by the bundled Under Your Hat file, as its App Store page
 * (https://apps.apple.com/us/app/id623592465) tells it: guess the word from the others' clues
 * before the clock runs out, each word got or passed. The points, the rounds and going over the
 * words are our own.
 */
import { quickRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { listed } from '#lib/core/testing/word-games/lists.ts';
import { describe, expect, it } from 'vitest';
import {
	category,
	countOf,
	endTurn,
	leaders,
	markWord,
	nextRound,
	nextTurn,
	readQuickGame,
	remarkWord,
	quickProblem,
	startQuick,
	startTurn,
	type QuickGame,
	type QuickSetup
} from './quick.ts';
import { OWN_WORDS } from './table.ts';

const QUICK = quickRules();

const setup: QuickSetup = { players: ['Alex', 'Bea'], seconds: 60, ...listed('movies') };
const own = (...ownWords: string[]) => ({ ...setup, list: OWN_WORDS, ownWords });
const first = () => 0;
/** Plays the turn up: marks each word in order, then time runs out. */
const played = (game: QuickGame, ...marks: boolean[]) =>
	endTurn(marks.reduce((g, got) => markWord(g, got, 1000, first), startTurn(game, 0, first)));

describe('a quick guessing game', () => {
	it('starts with two players or more, a clock and words', () => {
		expect(quickProblem(QUICK, setup)).toBeUndefined();
		expect(quickProblem(QUICK, { ...setup, players: ['Alex'] })).toBe('players');
		expect(quickProblem(QUICK, { ...setup, players: ['Alex', 'alex'] })).toBe('names');
		expect(quickProblem(QUICK, { ...setup, seconds: 0 })).toBe('clock');
		expect(quickProblem(QUICK, { ...setup, list: 'nope', pack: undefined })).toBe('list');
		expect(quickProblem(QUICK, own(' '))).toBe('words');
		expect(() => startQuick(QUICK, { ...setup, seconds: 0 })).toThrow('clock');
		expect(category(startQuick(QUICK, setup))).toBe('Movies');
		expect(category(startQuick(QUICK, own('Moon')))).toBeUndefined();
	});

	it('shows no word until the guesser is ready, then a new one after each', () => {
		const ready = startQuick(QUICK, own('Moon', 'Sun', 'Star'));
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
		const over = played(startQuick(QUICK, own('Moon', 'Sun', 'Star')), true, false);
		expect(over.turn.phase).toBe('review');
		expect(over.turn.words.map((w) => w.got)).toEqual([true, false, false]);
		const marked = remarkWord(over, 2);
		expect(countOf(marked.turn.words, true)).toBe(2);
		expect(nextTurn(marked).points).toEqual([2, 0]);
		expect(remarkWord(over, 9)).toBe(over);
	});

	it('takes no mark once time has run out', () => {
		const game = startTurn(startQuick(QUICK, setup), 0, first);
		const late = markWord(game, true, 60_000, first);
		expect(late.turn.phase).toBe('review');
		expect(countOf(late.turn.words, true)).toBe(0);
	});

	it('ends a turn when its words run out, and brings them back for the next', () => {
		const game = startTurn(startQuick(QUICK, own('Moon', 'Sun')), 0, first);
		const over = markWord(markWord(game, true, 1, first), true, 2, first);
		expect(over.turn).toMatchObject({ phase: 'review' });
		expect(over.turn.words).toHaveLength(2);
		expect(startTurn(nextTurn(over), 3, first).turn.word).toBe('Moon');
	});

	it('goes once round the table, then says who leads, and keeps the points for another round', () => {
		const words = own('Moon', 'Sun', 'Star', 'Comet', 'Cloud');
		const bea = nextTurn(played(startQuick(QUICK, words), true));
		expect(bea.turn).toMatchObject({ seat: 1, phase: 'ready', words: [] });
		const done = nextTurn(played(bea, true));
		expect(done.turn.phase).toBe('done');
		expect(done).toMatchObject({ points: [1, 1], added: [1, 1] });
		expect(leaders(done)).toEqual([0, 1]);
		expect(nextTurn(done)).toBe(done);
		const again = nextRound(done);
		expect(again).toMatchObject({ points: [1, 1], added: [0, 0] });
		expect(again.turn).toMatchObject({ seat: 0, phase: 'ready' });
		expect(leaders(startQuick(QUICK, words))).toEqual([]);
	});

	it('reads back only a game of its own format and id', () => {
		const game = startQuick(QUICK, setup);
		const saved = JSON.parse(JSON.stringify(game));
		expect(readQuickGame(saved, 'under-your-hat')).toEqual(game);
		expect(readQuickGame(saved, 'other')).toBeUndefined();
		expect(readQuickGame({ ...game, format: 1 }, 'under-your-hat')).toBeUndefined();
		expect(readQuickGame(null, 'under-your-hat')).toBeUndefined();
	});

	it('keeps the file with a game the app doesn’t bring, and plays by its size', () => {
		const rules = { ...QUICK, id: 'mine', setup: { ...QUICK.setup, min: 3 } };
		expect(quickProblem(rules, setup)).toBe('players');
		const game = startQuick(rules, { ...setup, players: ['Alex', 'Bea', 'Cal'] });
		expect(game).toMatchObject({ game: 'mine', rules: { id: 'mine' } });
		expect(readQuickGame(JSON.parse(JSON.stringify(game)), 'mine')).toEqual(game);
		expect(readQuickGame({ ...game, rules: undefined }, 'mine')).toBeUndefined();
	});
});
