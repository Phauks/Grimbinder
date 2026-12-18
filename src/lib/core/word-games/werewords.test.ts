/**
 * Werewords: the Mayor answers from a limited stock; the Seer and the werewolves know the word;
 * the werewolves hunt the Seer once it is found, the table hunts a werewolf if it is not. Rules
 * as https://gamerules.com/rules/werewords/ gives them.
 */
import { describe, expect, it } from 'vitest';
import {
	ANSWER_STOCK,
	answered,
	canAnswer,
	canName,
	cardOf,
	correct,
	namedSeer,
	nextRound,
	pointedAt,
	readWerewords,
	seen,
	setupProblem,
	startClock,
	startWerewords,
	timeUp,
	werewolfCount,
	type WerewordsGame
} from './werewords.ts';
import { clockLeft, OWN_WORDS } from './table.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];

/** Word Pancake, Alex (seat 0) the Mayor, Cal (seat 2) the Seer, Dee (seat 3) the werewolf. */
function game(): WerewordsGame {
	let g = startWerewords({
		players: PLAYERS,
		list: OWN_WORDS,
		ownWords: ['Pancake'],
		seconds: 240
	});
	g = { ...g, round: { ...g.round, mayor: 0, seer: 2, werewolves: [3] } };
	while (g.round.phase === 'deal') g = seen(g);
	return g;
}

describe('Werewords', () => {
	it('deals one Seer, never the Mayor, and one werewolf, two from 7 players', () => {
		// "2 werewolves for 7 or more players"
		expect(werewolfCount(6)).toBe(1);
		expect(werewolfCount(7)).toBe(2);
		for (let i = 0; i < 50; i++) {
			const players = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
			const { round } = startWerewords({ players, list: 'food', seconds: 240 });
			expect(round.seer).not.toBe(round.mayor);
			expect(round.werewolves).toHaveLength(2);
			expect(new Set(round.werewolves).size).toBe(2);
			expect(round.werewolves).not.toContain(round.seer);
		}
	});

	it('shows the word to the Mayor, the Seer and the werewolves only', () => {
		// "the mayor is still secretly on one of the previously mentioned teams"
		const g = game();
		expect(cardOf(g, 0)).toEqual({ role: 'villager', mayor: true, word: 'Pancake' });
		expect(cardOf(g, 2)).toEqual({ role: 'seer', mayor: false, word: 'Pancake' });
		expect(cardOf(g, 3)).toEqual({ role: 'werewolf', mayor: false, word: 'Pancake' });
		expect(cardOf(g, 1)).toEqual({ role: 'villager', mayor: false });
		expect(g.round.phase).toBe('ask');
	});

	it('shows each werewolf the other one', () => {
		const g = { ...game(), round: { ...game().round, werewolves: [1, 3] } };
		expect(cardOf(g, 1).pack).toEqual([3]);
		expect(cardOf(g, 3).pack).toEqual([1]);
	});

	it('takes each answer from its stock, Yes and No from one pile', () => {
		// "One Correct token, One So Close token, Ten Maybe tokens, Thirty-six double-sided yes/no tokens"
		let g = answered(answered(game(), 'yes', 0), 'no', 0);
		expect(g.round.answers.yesNo).toBe(ANSWER_STOCK.yesNo - 2);
		g = answered(g, 'soClose', 0);
		expect(canAnswer(g, 'soClose')).toBe(false);
		expect(answered(g, 'soClose', 0)).toBe(g);
	});

	it('the last Yes or No ends the questions and the table hunts a werewolf', () => {
		// "the mayor runs out of yes/no tokens"
		let g = startClock(game(), 0);
		g = { ...g, round: { ...g.round, answers: { ...g.round.answers, yesNo: 1 } } };
		g = answered(g, 'no', 10_000);
		expect(g.round).toMatchObject({ phase: 'werewolf', ranOut: 'answers' });
		expect(clockLeft(g.round.clock, 999_999)).toBe(4 * 60_000 - 10_000);
	});

	it('time running out sends the table to hunt a werewolf', () => {
		const g = timeUp(startClock(game(), 0));
		expect(g.round).toMatchObject({ phase: 'werewolf', ranOut: 'time' });
		expect(pointedAt(g, 3).round.outcome).toBe('caught');
		expect(pointedAt(g, 1).round.outcome).toBe('escaped');
	});

	it('once the word is found, the werewolves name the Seer, never the Mayor', () => {
		const g = correct(startClock(game(), 0), 30_000);
		expect(g.round.phase).toBe('seer');
		expect(g.round.hunt).toEqual({ left: 15_000, since: 30_000 });
		expect(canName(g)).toEqual([1, 2, 3, 4]);
		expect(namedSeer(g, 2).round.outcome).toBe('named');
		expect(namedSeer(g, 1).round.outcome).toBe('missed');
	});

	it('needs 4 to 10 players', () => {
		const setup = { list: 'food', seconds: 240 };
		expect(setupProblem({ ...setup, players: ['A', 'B', 'C'] })).toBe('players');
		expect(setupProblem({ ...setup, players: [...'ABCDEFGHIJK'] })).toBe('players');
		expect(setupProblem({ ...setup, players: PLAYERS })).toBeUndefined();
	});

	it('passes the Mayor on round the table with a fresh stock of answers', () => {
		const g = nextRound(answered(game(), 'yes', 0));
		expect(g.round.mayor).toBe(1);
		expect(g.round.answers).toEqual(ANSWER_STOCK);
	});

	it('reads back a saved game, and no game from another format', () => {
		const g = game();
		expect(readWerewords(JSON.parse(JSON.stringify(g)))).toEqual(g);
		expect(readWerewords({ ...g, format: 1 })).toBeUndefined();
	});
});
