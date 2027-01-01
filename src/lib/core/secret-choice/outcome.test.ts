import { describe, expect, it } from 'vitest';
import { isPick, secretOutcome } from './outcome.ts';
import { choose, isSaved, playAgain, setWinners, told, type SecretRound } from './round.ts';
import type { Picks, SecretChoiceRule } from './types.ts';

const base = { id: 'c', name: 'Choice', who: 'some', draw: 'nobody', seen: 'everyone' } as const;
const option = (id: string, beats?: string[]) => ({
	id,
	name: id,
	icon: id,
	...(beats ? { beats } : {})
});
const RPS: SecretChoiceRule = {
	...base,
	from: 'list',
	options: [option('rock', ['scissors']), option('paper', ['rock']), option('scissors', ['paper'])],
	wins: 'beats'
};
const number = (wins: SecretChoiceRule['wins']): SecretChoiceRule => ({
	...base,
	from: 'number',
	most: 10,
	wins
});
const DRAW = { winners: [], draw: true };

describe('who wins a secret choice', () => {
	it.each<[Picks, object]>([
		[
			{ a: 'paper', b: 'rock' },
			{ winners: ['a'], won: 'paper', beat: 'rock' }
		],
		[
			{ a: 'paper', b: 'scissors' },
			{ winners: ['b'], won: 'scissors', beat: 'paper' }
		],
		[
			{ a: 'rock', b: 'rock', c: 'scissors' },
			{ winners: ['a', 'b'], won: 'rock', beat: 'scissors' }
		],
		[{ a: 'rock', b: 'rock' }, DRAW],
		[{ a: 'rock', b: 'paper', c: 'scissors' }, DRAW]
	])('what beats what: %o', (picks, outcome) => {
		expect(secretOutcome(RPS, picks)).toEqual(outcome);
	});

	it.each<[SecretChoiceRule['wins'], Picks, object]>([
		['highest', { a: '9', b: '10', c: '2' }, { winners: ['b'], won: '10' }],
		['highest', { a: '9', b: '9', c: '2' }, DRAW],
		['lowest', { a: '9', b: '10', c: '0' }, { winners: ['c'], won: '0' }],
		['alone', { a: '3', b: '3', c: '4' }, { winners: ['c'] }],
		['alone', { a: '3', b: '3' }, DRAW],
		['most', { a: '3', b: '3', c: '4' }, { winners: [], won: '3' }],
		['most', { a: '3', b: '4' }, DRAW],
		['nobody', { a: '3', b: '4' }, { winners: [] }]
	])('%s: %o', (wins, picks, outcome) => {
		expect(secretOutcome(number(wins), picks)).toEqual(outcome);
	});

	it('takes only what it offers', () => {
		const seats = ['s1', 's2'];
		expect(isPick(RPS, 'rock', seats)).toBe(true);
		for (const bad of ['lava', '', 3, null, undefined]) expect(isPick(RPS, bad, seats)).toBe(false);
		expect(isPick(number('highest'), '10', seats)).toBe(true);
		for (const bad of ['11', '-1', '1.5', '01', 'x'])
			expect(isPick(number('highest'), bad, seats)).toBe(false);
		const player: SecretChoiceRule = { ...base, from: 'player', wins: 'most' };
		expect(isPick(player, 's2', seats)).toBe(true);
		expect(isPick(player, 's3', seats)).toBe(false);
	});
});

describe('a round', () => {
	const start: SecretRound = { id: 'x', rule: RPS, choosers: ['a', 'b'], round: 1, picks: {} };
	const both = (a: string, b: string) => choose(choose(start, 'a', a, []), 'b', b, []);

	it('tells who has chosen, and what only once all have', () => {
		const one = choose(start, 'a', 'rock', []);
		expect(told(one)).toMatchObject({ ready: ['a'] });
		expect(JSON.stringify({ ...told(one), rule: undefined })).not.toContain('rock');
		const done = both('rock', 'scissors');
		expect(told(done)).toMatchObject({
			picks: { a: 'rock', b: 'scissors' },
			outcome: { winners: ['a'] }
		});
	});

	it('keeps a choice once made, and takes none from anyone else', () => {
		const one = choose(start, 'a', 'rock', []);
		expect(choose(one, 'a', 'paper', [])).toBe(one);
		expect(choose(one, 'c', 'paper', [])).toBe(one);
	});

	it('is played again with nothing chosen', () => {
		expect(playAgain(both('rock', 'rock'))).toEqual({ ...start, round: 2 });
	});

	it('takes the Storyteller’s word for who won, and shows nothing that was chosen', () => {
		const set = setWinners(choose(start, 'a', 'rock', []), ['b', 'someone']);
		expect(set.outcome).toEqual({ winners: ['b'], byHand: true });
		expect(told(set).picks).toBeUndefined();
		expect(setWinners(start, []).outcome).toEqual({ winners: [], byHand: true, draw: true });
	});

	it('saves an executed player unless they lose', () => {
		const stakes = { seatId: 'a', savedBy: 'maddog' };
		const saved = (a: string, b: string) => isSaved({ ...both(a, b), stakes });
		expect(saved('rock', 'scissors')).toBe(true);
		expect(saved('rock', 'rock')).toBe(true);
		expect(saved('rock', 'paper')).toBe(false);
	});
});
