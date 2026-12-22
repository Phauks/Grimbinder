/** Cheese Thief: rules as https://rulespal.com/cheese-thief/rulebook gives them. */
import { describe, expect, it } from 'vitest';
import {
	awakeAt,
	DICE_FORMAT,
	canPeek,
	chooseFollowers,
	chooseHour,
	finished,
	followerChoice,
	followers,
	learnedBy,
	needsChoice,
	peekAt,
	readDice,
	result,
	setupProblem,
	startDice,
	voted,
	type DiceGame
} from './dice.ts';
import { nextTurn } from './night.ts';
import { nightRules } from './rules.ts';

const RULES = nightRules('cheese-thief');

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];

/** A game with these roles and dice, in its first round. */
function table(roles: string[], dice: (number | number[])[]): DiceGame {
	return {
		format: DICE_FORMAT,
		game: 'cheese-thief',
		players: NAMES.slice(0, roles.length),
		roles,
		dice: dice.map((d) => (Array.isArray(d) ? d : [d])),
		choices: roles.map(() => ({})),
		phase: 'night',
		done: roles.map(() => false)
	};
}
const sleepy = (n: number): string[] => Array.from({ length: n }, () => 'sleepyhead');

describe('setup', () => {
	it('plays with 4 to 8 players, the Fall Mouse from 6', () => {
		expect(setupProblem(RULES, { players: NAMES.slice(0, 3), optional: [] })).toBe('players');
		expect(setupProblem(RULES, { players: NAMES.slice(0, 5), optional: ['fallmouse'] })).toBe(
			'optional'
		);
		expect(setupProblem(RULES, { players: NAMES.slice(0, 6), optional: ['fallmouse'] })).toBe(
			undefined
		);
	});
	it('deals one Thief and rolls one die each, two each at 4 players', () => {
		const five = startDice(RULES, { players: NAMES.slice(0, 5), optional: [] });
		expect(five.roles.filter((r) => r === 'thief')).toHaveLength(1);
		expect(five.dice.every((d) => d.length === 1 && d[0] >= 1 && d[0] <= 6)).toBe(true);
		const four = startDice(RULES, { players: NAMES.slice(0, 4), optional: [] });
		expect(four.dice.every((d) => d.length === 2)).toBe(true);
		const mouse = startDice(RULES, { players: NAMES.slice(0, 6), optional: ['fallmouse'] });
		expect(mouse.roles.filter((r) => r === 'fallmouse')).toHaveLength(1);
	});
});

describe('the night', () => {
	it('a Sleepyhead awake alone may peek at one die, and sees it next round', () => {
		let game = table(['thief', ...sleepy(4)], [5, 3, 1, 1, 6]);
		expect(canPeek(game, 1)).toBe(true);
		expect(canPeek(game, 2)).toBe(false);
		game = peekAt(game, 1, 4);
		expect(learnedBy(game, 1)).toEqual([
			{ kind: 'awake', hour: 3, with: [] },
			{ kind: 'peeked', seat: 4, dice: [6] }
		]);
		expect(learnedBy(game, 2)).toEqual([{ kind: 'awake', hour: 1, with: [3] }]);
	});

	it('the Thief takes the cheese whoever is awake, and they see it', () => {
		const game = table(['thief', ...sleepy(5)], [2, 2, 4, 5, 6, 1]);
		expect(learnedBy(game, 1)).toEqual([{ kind: 'awake', hour: 2, with: [0], taker: 0 }]);
	});

	it('at 5 players the one Sleepyhead who watched becomes the Follower', () => {
		const game = table(['thief', ...sleepy(4)], [2, 2, 4, 5, 6]);
		expect(followerChoice(game)).toBeUndefined();
		expect(followers(game)).toEqual([1]);
		expect(learnedBy(game, 1)).toContainEqual({ kind: 'follower', knows: [0] });
		expect(learnedBy(game, 0)).toContainEqual({ kind: 'followers', seats: [1] });
	});

	it('at 5 players the Thief chooses when more than one watched', () => {
		let game = table(['thief', ...sleepy(4)], [2, 2, 2, 5, 6]);
		expect(followerChoice(game)).toEqual({ seats: [1, 2], count: 1, watchers: true });
		expect(needsChoice(game, 0)).toBe(true);
		game = chooseFollowers(game, [2]);
		expect(followers(game)).toEqual([2]);
	});

	it('at 6 the Thief picks one Follower, at 7 and 8 two; at 7 the two know only each other', () => {
		const six = table(['thief', ...sleepy(5)], [1, 2, 3, 4, 5, 6]);
		expect(followerChoice(six)).toEqual({ seats: [1, 2, 3, 4, 5], count: 1, watchers: false });
		const seven = chooseFollowers(table(['thief', ...sleepy(6)], [1, 2, 3, 4, 5, 6, 6]), [2, 5]);
		expect(learnedBy(seven, 2)).toContainEqual({ kind: 'follower', knows: [5] });
		const eight = chooseFollowers(table(['thief', ...sleepy(7)], [1, 2, 3, 4, 5, 6, 6, 3]), [2, 5]);
		expect(learnedBy(eight, 2)).toContainEqual({ kind: 'follower', knows: [0, 5] });
	});

	it('at 4 players a Sleepyhead chooses one die’s hour, the Thief wakes at both, and no one peeks', () => {
		let game = table(
			['thief', ...sleepy(3)],
			[
				[2, 5],
				[5, 1],
				[3, 4],
				[6, 6]
			]
		);
		expect(needsChoice(game, 1)).toBe(true);
		expect(finished(game, 1).done[1]).toBe(false);
		game = chooseHour(game, 1, 5);
		game = chooseHour(game, 2, 3);
		expect(awakeAt(game, 5)).toEqual([0, 1]);
		expect(canPeek(game, 2)).toBe(false);
		expect(learnedBy(game, 0)).toEqual([
			{ kind: 'awake', hour: 2, with: [] },
			{ kind: 'awake', hour: 5, with: [1] }
		]);
	});

	it('two rounds, in any order, then the day', () => {
		let game = table(
			['thief', ...sleepy(3)],
			[
				[2, 5],
				[5, 1],
				[3, 4],
				[6, 6]
			]
		);
		for (const [seat, hour] of [
			[1, 5],
			[2, 3],
			[3, 6]
		])
			game = chooseHour(game, seat, hour);
		expect(nextTurn(game)).toBe(0);
		for (const seat of [3, 0, 1, 2]) game = finished(game, seat);
		expect(game.phase).toBe('learn');
		for (const seat of [0, 1, 2, 3]) game = finished(game, seat);
		expect(game.phase).toBe('day');
	});
});

describe('the vote', () => {
	const six = () =>
		chooseFollowers(
			table(
				['thief', 'sleepyhead', 'sleepyhead', 'fallmouse', 'sleepyhead', 'sleepyhead'],
				[1, 2, 3, 4, 5, 6]
			),
			[4]
		);
	it('the Sleepyheads win when the Thief has the most votes, tied or not', () => {
		expect(result(voted(six(), [0, 2]))).toEqual({
			sides: ['sleepyheads'],
			roles: [],
			winners: [1, 2, 5]
		});
	});
	it('otherwise the Thief and the Followers win', () => {
		expect(result(voted(six(), [1]))).toEqual({ sides: ['thief'], roles: [], winners: [0, 4] });
	});
	it('the Fall Mouse wins alone with the most votes', () => {
		expect(result(voted(six(), [3]))).toEqual({ sides: [], roles: ['fallmouse'], winners: [3] });
	});
});

it('reads a saved game of this format only', () => {
	const game = table(['thief', ...sleepy(3)], [1, 2, 3, 4]);
	expect(readDice(JSON.parse(JSON.stringify(game)))).toEqual(game);
	expect(readDice({ ...game, format: 1 })).toBeUndefined();
});
