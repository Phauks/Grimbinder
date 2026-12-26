/**
 * A game of made-up answers on each player's own device: who may make each move, and that the Prospector is sent
 * neither the real answer nor who has it.
 */
import { QUESTION_KINDS } from '#lib/core/testing/word-games/lists.ts';
import { goldRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	parseBluffAction,
	parseBluffSetup,
	bluffParty,
	bluffAct,
	bluffTableView,
	type BluffAction
} from './bluff-party.ts';
import type { BluffGame } from './bluff.ts';

const GOLD = goldRules();
const PARTY = bluffParty(GOLD);
const PETS = QUESTION_KINDS;

const none = () => 0;
/** Alex (seat 0) guesses, Bea (seat 1) is the Real Gold. */
const table = () => {
	const names = ['Alex', 'Bea', 'Cal', 'Dee'];
	const game = PARTY.start({ turns: 1, kind: 'pets', packs: PETS }, names, none, 0);
	return { ...game, turn: { ...game.turn, honest: 1 } };
};
const act = (game: BluffGame, by: Actor, action: BluffAction) => bluffAct(game, by, action, none);
function play(start: BluffGame, moves: [Actor, BluffAction][]): BluffGame {
	return moves.reduce((game, [by, action]) => {
		const next = act(game, by, action);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const says = (seat: number, text: string): [Actor, BluffAction] => [
	seat,
	{ type: 'answer', at: 1, text }
];
const guessing = () => play(table(), [says(2, 'biscuit'), says(1, ''), says(3, 'Colonel Paws')]);

describe('a game of made-up answers on each player’s own device', () => {
	it('sends the real answer to everyone but the Prospector, and never to the table', () => {
		const game = play(table(), [says(2, 'Biscuit')]);
		const { answer, article } = game.turn.question;
		const sees = (seat: number) => PARTY.seatView(game, seat, 0);
		expect(sees(0)).toEqual({ seat: 0 });
		expect(sees(1)).toEqual({ seat: 1, real: answer, honest: true });
		expect(sees(2)).toEqual({ seat: 2, real: answer, answer: 'Biscuit' });
		const shown = bluffTableView(game);
		expect(shown).toMatchObject({ given: 1, of: 3, answers: [] });
		expect(shown).not.toHaveProperty('source');
		expect(JSON.stringify(shown)).not.toContain('Biscuit');
		expect(JSON.stringify(shown)).not.toContain(answer);
		expect(article).toBeTruthy();
	});

	it('shows every answer once all are in, and only a called one for what it is', () => {
		const shown = bluffTableView(play(guessing(), [[0, { type: 'call', seat: 2 }]]));
		expect(shown.phase).toBe('guess');
		expect(shown.answers.find((a) => a.seat === 2)).toEqual({
			seat: 2,
			text: 'Biscuit',
			called: true,
			fake: true
		});
		expect(
			shown.answers
				.filter((a) => a.fake === undefined)
				.map((a) => a.seat)
				.sort()
		).toEqual([1, 3]);
		expect(shown).not.toHaveProperty('honest');
	});

	it('lets only the Prospector guess, and only the others answer', () => {
		expect(act(table(), 0, { type: 'answer', at: 1, text: 'Rex' })).toBe('seat');
		expect(act(table(), 2, { type: 'answer', at: 2, text: 'Rex' })).toBe('phase');
		expect(act(table(), 2, { type: 'answer', at: 1, text: ' ' })).toBe('blank');
		const real = table().turn.question.answer;
		expect(act(table(), 2, { type: 'answer', at: 1, text: real })).toBe('real');
		expect(act(guessing(), 2, { type: 'call', seat: 1 })).toBe('seat');
		expect(act(guessing(), 0, { type: 'call', seat: 0 })).toBe('answer');
		expect(act(guessing(), 3, { type: 'stop' })).toBe('seat');
		expect(PARTY.waitingOn(table(), 0)).toEqual([1, 2, 3]);
		expect(PARTY.waitingOn(guessing(), 0)).toEqual([0]);
	});

	it('links the answer’s source once the turn is over, then moves on once', () => {
		const done = play(guessing(), [
			[0, { type: 'call', seat: 3 }],
			[0, { type: 'stop' }]
		]);
		const shown = bluffTableView(done);
		expect(shown).toMatchObject({ outcome: 'stopped', honest: 1, added: [1, 0, 1, 0] });
		expect(shown.source?.article).toBe(done.turn.question.article);
		const next = play(done, [[3, { type: 'next', at: 1 }]]);
		expect(bluffTableView(next)).toMatchObject({ at: 2, turns: 4, guesser: 1 });
		expect(act(next, 2, { type: 'next', at: 1 })).toBe('phase');
	});

	it('lets the host go on without whoever left, once there is a fake to find', () => {
		expect(act(table(), 2, { type: 'skip' })).toBe('host');
		expect(act(play(table(), [says(1, '')]), 'host', { type: 'skip' })).toBe('answers');
		const game = play(table(), [says(2, 'Biscuit'), ['host', { type: 'skip' }]]);
		// Dee never answered, and scores nothing from it; the Real Gold's answer was known anyway.
		expect(
			bluffTableView(game)
				.answers.map((a) => a.seat)
				.sort()
		).toEqual([1, 2]);
		const lost = play(game, [[0, { type: 'call', seat: 1 }]]);
		expect(lost.points).toEqual([0, 1, 1, 0]);
		expect(play(guessing(), [['host', { type: 'skip' }]]).turn.outcome).toBe('stopped');
	});

	it('lets the host ask another question before the answers are in', () => {
		const game = play(table(), [says(2, 'Biscuit'), ['host', { type: 'swap' }]]);
		expect(game.turn.question).not.toEqual(table().turn.question);
		expect(game).toMatchObject({ at: 1, turn: { guesser: 0, answers: [null, null, null, null] } });
		expect(act(guessing(), 'host', { type: 'swap' })).toBe('phase');
		expect(act(table(), 1, { type: 'swap' })).toBe('host');
	});

	it('reads only moves and setups it knows', () => {
		expect(parseBluffAction({ type: 'answer', at: 1, text: 'Rex', x: 1 })).toEqual({
			type: 'answer',
			at: 1,
			text: 'Rex'
		});
		for (const bad of [null, 'stop', { type: 'call' }, { type: 'answer', at: 1 }, { type: 'x' }])
			expect(parseBluffAction(bad)).toBeNull();
		const sent = { turns: 2, kind: 'all', packs: QUESTION_KINDS };
		expect(parseBluffSetup(GOLD, sent, 4)).toEqual(sent);
		expect(parseBluffSetup(GOLD, sent, 3)).toBeNull();
		expect(parseBluffSetup(GOLD, { ...sent, turns: 9 }, 4)).toBeNull();
		expect(parseBluffSetup(GOLD, { ...sent, turns: 1, kind: 'nope' }, 4)).toBeNull();
	});
});
