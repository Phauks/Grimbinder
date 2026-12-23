/**
 * A night of dice: the setup, the two rounds and saved games. What each player sees, and who
 * wins, is checked by the game's own tests (data/ruleset/cheese-thief.tests.json).
 */
import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import {
	chooseHour,
	DICE_FORMAT,
	finished,
	readDice,
	setupProblem,
	startDice,
	type DiceGame
} from './dice.ts';
import { nextTurn } from './night.ts';

const RULES = nightRules('pie-thief');

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];

/** A game with these roles and dice, in its first round. */
function table(roles: string[], dice: (number | number[])[]): DiceGame {
	return {
		format: DICE_FORMAT,
		game: 'pie-thief',
		rules: RULES,
		players: NAMES.slice(0, roles.length),
		roles,
		dice: dice.map((d) => (Array.isArray(d) ? d : [d])),
		choices: roles.map(() => ({})),
		phase: 'night',
		done: roles.map(() => false)
	};
}
const sleepy = (n: number): string[] => Array.from({ length: n }, () => 'farmhand');

describe('setup', () => {
	it('plays with 4 to 8 players, the Patsy from 6', () => {
		expect(setupProblem(RULES, { players: NAMES.slice(0, 3), optional: [] })).toBe('players');
		expect(setupProblem(RULES, { players: NAMES.slice(0, 5), optional: ['patsy'] })).toBe(
			'optional'
		);
		expect(setupProblem(RULES, { players: NAMES.slice(0, 6), optional: ['patsy'] })).toBe(
			undefined
		);
	});
	it('deals one Thief and rolls one die each, two each at 4 players', () => {
		const five = startDice(RULES, { players: NAMES.slice(0, 5), optional: [] });
		expect(five.roles.filter((r) => r === 'thief')).toHaveLength(1);
		expect(five.dice.every((d) => d.length === 1 && d[0] >= 1 && d[0] <= 6)).toBe(true);
		const four = startDice(RULES, { players: NAMES.slice(0, 4), optional: [] });
		expect(four.dice.every((d) => d.length === 2)).toBe(true);
		const mouse = startDice(RULES, { players: NAMES.slice(0, 6), optional: ['patsy'] });
		expect(mouse.roles.filter((r) => r === 'patsy')).toHaveLength(1);
	});
});

describe('the night', () => {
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

it('reads a saved game of this format only', () => {
	const game = table(['thief', ...sleepy(3)], [1, 2, 3, 4]);
	expect(readDice(JSON.parse(JSON.stringify(game)))).toEqual(game);
	expect(readDice({ ...game, format: 1 })).toBeUndefined();
});
