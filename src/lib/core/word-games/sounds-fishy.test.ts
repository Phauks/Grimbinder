import { describe, expect, it } from 'vitest';
import { QUESTION_KINDS } from './questions.ts';
import {
	answered,
	answering,
	answerProblem,
	called,
	isOver,
	nextTurn,
	readSoundsFishy,
	setupProblem,
	skipped,
	startSoundsFishy,
	stopped,
	tidyAnswer,
	usualTurns,
	winners,
	type SoundsFishyGame
} from './sounds-fishy.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dev', 'Eve'];
const setup = { players: PLAYERS, turns: 1, kind: 'all' };

/** Every player's answer in, Bea (seat 1) the Kipper: Alex is guessing. */
function guessing(): SoundsFishyGame {
	const start = startSoundsFishy(setup, () => 0);
	const game = { ...start, turn: { ...start.turn, kipper: 1 } };
	return answering(game).reduce((g, seat) => answered(g, seat, `fake ${seat}`), game);
}

// Points and turns: https://rulespal.com/sounds-fishy/rulebook
describe('Sounds Fishy', () => {
	it('plays two turns each at 4 or 5 players and one from 6', () => {
		expect([4, 5, 6, 10].map(usualTurns)).toEqual([2, 2, 1, 1]);
	});

	it('needs 4 to 10 players and a kind of question it has', () => {
		expect(setupProblem(setup)).toBeUndefined();
		expect(setupProblem({ ...setup, players: PLAYERS.slice(0, 3) })).toBe('players');
		expect(setupProblem({ ...setup, players: Array.from({ length: 11 }, (_, i) => `P${i}`) })).toBe(
			'players'
		);
		expect(setupProblem({ ...setup, kind: 'nothing' })).toBe('list');
	});

	it('waits for everyone but the Guesser, then the Guesser is up', () => {
		const start = startSoundsFishy(setup);
		expect(answering(start)).toEqual([1, 2, 3, 4]);
		const { turn } = guessing();
		expect(turn.phase).toBe('guess');
		expect(turn.answers[0]).toBeNull();
		expect(turn.order.toSorted()).toEqual([1, 2, 3, 4]);
	});

	it('has the Kipper give the real answer, whatever they send', () => {
		const { turn } = guessing();
		expect(turn.answers[1]).toBe(tidyAnswer(turn.question.answer));
	});

	it('asks every kind as often, however many questions it holds', () => {
		QUESTION_KINDS.forEach((kind, at) => {
			const { question } = startSoundsFishy(setup, () => at / QUESTION_KINDS.length).turn;
			expect(kind.questions).toContainEqual(question);
		});
	});

	it('turns down a fake that is blank or the real answer', () => {
		const game = startSoundsFishy(setup);
		const real = game.turn.question.answer;
		expect(answerProblem(game, '  ')).toBe('blank');
		expect(answerProblem(game, ` ${real.toUpperCase()}. `)).toBe('real');
		expect(answerProblem(game, 'A plausible fib')).toBeUndefined();
	});

	it('gives the Guesser a point for each Red Herring and one more for them all', () => {
		const done = [2, 3, 4].reduce(called, guessing());
		expect(done.turn.outcome).toBe('caught');
		expect(done.points).toEqual([4, 0, 0, 0, 0]);
	});

	it('gives the Guesser nothing once the Kipper is caught too early', () => {
		const done = [2, 1].reduce(called, guessing());
		expect(done.turn.outcome).toBe('lost');
		// The Kipper: one for each of the two not caught. Uncaught Herrings: two caught, the
		// Kipper among them.
		expect(done.points).toEqual([0, 2, 0, 2, 2]);
	});

	it('lets the Guesser stop and keep what they have', () => {
		const done = stopped(called(guessing(), 3));
		expect(done.turn.outcome).toBe('stopped');
		expect(done.points).toEqual([1, 0, 1, 0, 1]);
		expect(called(done, 2)).toBe(done);
	});

	it('passes the Guesser on with a new question until everyone has guessed', () => {
		let game = startSoundsFishy(setup);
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
		const game = startSoundsFishy(setup);
		const next = skipped(game);
		expect(next.turn.guesser).toBe(0);
		expect(next.at).toBe(1);
		expect(next.turn.question).not.toEqual(game.turn.question);
	});

	it('reads its own saved game, and none of another format', () => {
		const game = guessing();
		expect(readSoundsFishy(JSON.parse(JSON.stringify(game)))).toEqual(game);
		expect(readSoundsFishy({ ...game, format: 99 })).toBeUndefined();
		expect(readSoundsFishy(null)).toBeUndefined();
	});
});
