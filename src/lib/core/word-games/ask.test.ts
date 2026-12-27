/**
 * What the secret word games of questions keep beside their rules, which their own tests files
 * (`testing/games/leading-question.tests.json`, `moonword.tests.json`) encode: the clocks, the deal, the
 * setup and the saved game.
 */
import { askRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { listed } from '#lib/core/testing/word-games/lists.ts';
import { describe, expect, it } from 'vitest';
import type { AskRules } from './ask-rules.ts';
import {
	allLooked,
	answered,
	askProblem,
	askTimeUp,
	foundWord,
	looked,
	nextAsk,
	nextToLook,
	readAskGame,
	runClock,
	seatsWith,
	startAsk,
	type AskGame
} from './ask.ts';
import { clockLeft, OWN_WORDS } from './table.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const leading = askRules('leading-question');
const moonword = askRules('moonword');

const game = (rules: AskRules, players = PLAYERS): AskGame =>
	allLooked(startAsk(rules, { players, list: OWN_WORDS, ownWords: ['Pancake'], seconds: 240 }));

describe('a secret word game of questions', () => {
	it('is looked at in turn on one phone, and then the questions begin', () => {
		let g = startAsk(leading, { players: PLAYERS, ...listed('food'), seconds: 300 });
		for (const seat of PLAYERS.keys()) {
			expect(nextToLook(g)).toBe(seat);
			g = looked(g);
		}
		expect(nextToLook(g)).toBeUndefined();
		expect(g.round).toMatchObject({ phase: 'ask', clock: { left: 300_000 } });
	});

	it('never deals the one who answers a role they may not have', () => {
		const players = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
		for (let i = 0; i < 50; i++) {
			const g = game(moonword, players);
			expect(seatsWith(g, 'seer')).toHaveLength(1);
			expect(seatsWith(g, 'seer')).not.toContain(g.round.answerer);
			expect(seatsWith(g, 'werewolf')).toHaveLength(2);
			expect(game(leading).round.roles[game(leading).round.answerer]).toBeDefined();
		}
	});

	it('stops the clock when the word is found, and starts that of a role’s talk', () => {
		const found = foundWord(runClock(game(leading), true, 0), 60_000, 3);
		expect(clockLeft(found.round.clock, 999_999)).toBe(180_000);
		expect(found.round.talk).toBeUndefined();
		const hunt = foundWord(runClock(game(moonword), true, 0), 30_000);
		expect(hunt.round.talk).toEqual({ left: 15_000, since: 30_000 });
	});

	it('stops the clock when the answers run out, and runs it out with the time', () => {
		let g = runClock(game(moonword), true, 0);
		g = { ...g, round: { ...g.round, answers: { yesNo: 1, maybe: 0, soClose: 0 } } };
		expect(clockLeft(answered(g, 'no', 10_000).round.clock, 999_999)).toBe(230_000);
		expect(askTimeUp(g, 0).round).toMatchObject({ ranOut: 'time', clock: { left: 0 } });
	});

	it('leaves the game as it is for an answer with none left', () => {
		const g = answered(game(moonword), 'soClose', 0);
		expect(answered(g, 'soClose', 0)).toBe(g);
	});

	it('says what keeps a setup from starting', () => {
		const setup = { ...listed('food'), seconds: 240, players: PLAYERS };
		expect(askProblem(moonword, setup)).toBeUndefined();
		expect(askProblem(moonword, { ...setup, players: [...'ABC'] })).toBe('players');
		expect(askProblem(moonword, { ...setup, players: [...'ABCDEFGHIJK'] })).toBe('players');
		expect(askProblem(leading, { ...setup, players: ['A', 'A', 'B', 'C'] })).toBe('names');
		expect(askProblem(leading, { ...setup, list: 'nope', pack: undefined })).toBe('list');
		expect(askProblem(leading, { ...setup, list: OWN_WORDS, ownWords: [] })).toBe('words');
		expect(askProblem(leading, { ...setup, seconds: 0 })).toBe('clock');
	});

	it('passes the answering on round the table, with every answer back', () => {
		const g = answered(game(moonword), 'yes', 0);
		const next = nextAsk(g);
		expect(next.round.answerer).toBe((g.round.answerer + 1) % PLAYERS.length);
		expect(next.round.answers).toEqual(moonword.questions.answers);
	});

	it('reads back a saved game, and no game from another format or of another name', () => {
		const g = game(leading);
		expect(readAskGame(JSON.parse(JSON.stringify(g)), 'leading-question')).toEqual(g);
		expect(readAskGame({ ...g, format: 1 }, 'leading-question')).toBeUndefined();
		expect(readAskGame(g, 'moonword')).toBeUndefined();
	});

	it('keeps the file it is played by', () => {
		const own = { ...leading, id: 'who-knew' };
		const g = game(own);
		expect(g.rules).toBe(own);
		expect(readAskGame(g, 'who-knew')).toEqual(g);
		expect(readAskGame({ ...g, rules: undefined }, 'who-knew')).toBeUndefined();
	});
});
