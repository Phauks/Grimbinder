import { goldRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { usualTurns } from './bluff-rules.ts';
import { QUESTION_KINDS } from '#lib/core/testing/word-games/lists.ts';
import {
	answered,
	answering,
	answerProblem,
	called,
	isOver,
	nextTurn,
	readBluffGame,
	bluffProblem,
	skipped,
	startBluff,
	stopped,
	tidyAnswer,
	winners,
	type BluffGame
} from './bluff.ts';

const GOLD = goldRules();
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dev', 'Eve'];
const setup = { players: PLAYERS, turns: 1, kind: 'all', packs: QUESTION_KINDS };

/** Every player's answer in, Bea (seat 1) the Real Gold: Alex is guessing. */
function guessing(): BluffGame {
	const start = startBluff(GOLD, setup, () => 0);
	const game = { ...start, turn: { ...start.turn, honest: 1 } };
	return answering(game).reduce((g, seat) => answered(g, seat, `fake ${seat}`), game);
}

// Points and turns, by Rodeo Clown's Gold's rules
describe('a game of made-up answers, by the Rodeo Clown’s Gold file', () => {
	it('plays two turns each at 4 or 5 players and one from 6', () => {
		expect([4, 5, 6, 10].map((players) => usualTurns(GOLD, players))).toEqual([2, 2, 1, 1]);
	});

	it('needs 4 to 10 players and a kind of question it has', () => {
		expect(bluffProblem(GOLD, setup)).toBeUndefined();
		expect(bluffProblem(GOLD, { ...setup, players: PLAYERS.slice(0, 3) })).toBe('players');
		expect(
			bluffProblem(GOLD, { ...setup, players: Array.from({ length: 11 }, (_, i) => `P${i}`) })
		).toBe('players');
		expect(bluffProblem(GOLD, { ...setup, kind: 'nothing' })).toBe('list');
	});

	it('waits for everyone but the Prospector, then the Prospector is up', () => {
		const start = startBluff(GOLD, setup);
		expect(answering(start)).toEqual([1, 2, 3, 4]);
		const { turn } = guessing();
		expect(turn.phase).toBe('guess');
		expect(turn.answers[0]).toBeNull();
		expect(turn.order.toSorted()).toEqual([1, 2, 3, 4]);
	});

	it('has the Real Gold give the real answer, whatever they send', () => {
		const { turn } = guessing();
		expect(turn.answers[1]).toBe(tidyAnswer(turn.question.answer));
	});

	it('asks every kind as often, however many questions it holds', () => {
		QUESTION_KINDS.forEach((kind, at) => {
			const { question } = startBluff(GOLD, setup, () => at / QUESTION_KINDS.length).turn;
			expect(kind.questions).toContainEqual(question);
		});
	});

	it('turns down a fake that is blank or the real answer', () => {
		const game = startBluff(GOLD, setup);
		const real = game.turn.question.answer;
		expect(answerProblem(game, '  ')).toBe('blank');
		expect(answerProblem(game, ` ${real.toUpperCase()}. `)).toBe('real');
		expect(answerProblem(game, 'A plausible fib')).toBeUndefined();
	});

	it('gives the Prospector a point for each Rodeo Clown’s Gold and one more for them all', () => {
		const done = [2, 3, 4].reduce(called, guessing());
		expect(done.turn.outcome).toBe('caught');
		expect(done.points).toEqual([4, 0, 0, 0, 0]);
	});

	it('gives the Prospector nothing once the Real Gold is caught too early', () => {
		const done = [2, 1].reduce(called, guessing());
		expect(done.turn.outcome).toBe('lost');
		// The Real Gold: one for each of the two not caught. Uncaught Rodeo Clown's Gold: two caught, the
		// Real Gold among them.
		expect(done.points).toEqual([0, 2, 0, 2, 2]);
	});

	it('lets the Prospector stop and keep what they have', () => {
		const done = stopped(called(guessing(), 3));
		expect(done.turn.outcome).toBe('stopped');
		expect(done.points).toEqual([1, 0, 1, 0, 1]);
		expect(called(done, 2)).toBe(done);
	});

	it('passes the Prospector on with a new question until everyone has guessed', () => {
		let game = startBluff(GOLD, setup);
		const asked = new Set<string>();
		for (let at = 1; at <= PLAYERS.length; at++) {
			expect(game.turn.guesser).toBe(at - 1);
			asked.add(game.turn.question.question);
			game = answering(game).reduce((g, seat) => answered(g, seat, `fake ${seat}`), game);
			game = stopped(game);
			if (at < PLAYERS.length) game = nextTurn(game);
		}
		expect(asked.size).toBe(PLAYERS.length);
		expect(isOver(game)).toBe(true);
		expect(nextTurn(game)).toBe(game);
		expect(winners(game)).toEqual([0, 1, 2, 3, 4]);
	});

	it('swaps a question for another, the same player guessing', () => {
		const game = startBluff(GOLD, setup);
		const next = skipped(game);
		expect(next.turn.guesser).toBe(0);
		expect(next.at).toBe(1);
		expect(next.turn.question).not.toEqual(game.turn.question);
	});

	it('scores by the file', () => {
		const rules = { ...GOLD, id: 'mine', points: { caught: 2, all: 5, away: 3, honest: 4 } };
		const start = (game: BluffGame): BluffGame => ({ ...game, game: 'mine', rules });
		expect([2, 3, 4].reduce(called, start(guessing())).points).toEqual([11, 0, 0, 0, 0]);
		expect([2, 1].reduce(called, start(guessing())).points).toEqual([0, 8, 0, 6, 6]);
	});

	it('reads its own saved game, and none of another format or id', () => {
		const game = guessing();
		const saved = JSON.parse(JSON.stringify(game));
		expect(readBluffGame(saved, 'fools-gold')).toEqual(game);
		expect(readBluffGame(saved, 'other')).toBeUndefined();
		expect(readBluffGame({ ...game, format: 1 }, 'fools-gold')).toBeUndefined();
		expect(readBluffGame(null, 'fools-gold')).toBeUndefined();
	});

	it('keeps the file with a game the app doesn’t bring', () => {
		const rules = { ...GOLD, id: 'mine' };
		const game = startBluff(rules, setup);
		expect(game).toMatchObject({ game: 'mine', rules: { id: 'mine' } });
		expect(readBluffGame(JSON.parse(JSON.stringify(game)), 'mine')).toEqual(game);
		expect(readBluffGame({ ...game, rules: undefined }, 'mine')).toBeUndefined();
	});
});
