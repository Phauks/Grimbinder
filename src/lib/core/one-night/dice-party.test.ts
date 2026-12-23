/**
 * Pie Thief on each player's own device: every move checked, each phone seeing only its own
 * seat. Rules as https://rulespal.com/cheese-thief/rulebook gives them: "everyone points
 * simultaneously to another player of their choice", and "If more than one player receives
 * the highest number of votes, all their cards are revealed".
 */
import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import { DICE_FORMAT, type DiceGame } from './dice.ts';
import {
	diceAct,
	diceSeatView,
	diceTableView,
	parseDiceAction,
	parseDiceSetup,
	type DiceAction
} from './dice-party.ts';
import { nightWaitingOn } from './table-day.ts';

const RULES = nightRules('pie-thief');
const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay'];
const NOW = 1_000_000;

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
		done: roles.map(() => false),
		clock: { left: 60_000 }
	};
}

function play(game: DiceGame, moves: [Actor, DiceAction][]): DiceGame {
	return moves.reduce((g, [by, action]) => {
		const next = diceAct(g, by, action, NOW);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, game);
}

const night = (game: DiceGame, extra: Partial<Record<number, DiceAction>> = {}) =>
	play(
		game,
		game.players.map((_, s): [Actor, DiceAction] => [s, extra[s] ?? { type: 'night' }])
	);
const learn = (game: DiceGame) =>
	play(
		game,
		game.players.map((_, s): [Actor, DiceAction] => [s, { type: 'done' }])
	);

describe('the night, each on their own device', () => {
	// 6 players: the Thief at 3 with Cal, Dee alone at 5.
	const six = table(
		['thief', 'farmhand', 'farmhand', 'farmhand', 'farmhand', 'farmhand'],
		[3, 1, 3, 5, 1, 2]
	);

	it('a phone sees its own role and die, and its own choices only', () => {
		expect(diceSeatView(six, 3)).toEqual({
			seat: 3,
			role: 'farmhand',
			dice: [5],
			done: false,
			hours: [5],
			peek: [0, 1, 2, 4, 5]
		});
		expect(diceSeatView(six, 0).followers).toEqual({
			seats: [1, 2, 3, 4, 5],
			count: 1,
			watchers: false
		});
		expect(JSON.stringify(diceSeatView(six, 1))).not.toContain('thief');
		expect(diceTableView(six, NOW).end).toBeUndefined();
	});

	it('refuses choices the role does not have', () => {
		expect(diceAct(six, 1, { type: 'night', peek: 0 }, NOW)).toBe('peek');
		expect(diceAct(six, 0, { type: 'night' }, NOW)).toBe('followers');
		expect(diceAct(six, 0, { type: 'night', followers: [0] }, NOW)).toBe('followers');
		expect(diceAct(six, 1, { type: 'night', followers: [2] }, NOW)).toBe('followers');
		expect(diceAct(six, 1, { type: 'night', hour: 1 }, NOW)).toBe('hour');
		expect(diceAct(six, 1, { type: 'done' }, NOW)).toBe('phase');
	});

	it('everyone chooses at once, then each sees what they saw', () => {
		const seen = night(six, {
			0: { type: 'night', followers: [4] },
			3: { type: 'night', peek: 0 }
		});
		expect(seen.phase).toBe('learn');
		expect(diceSeatView(seen, 2).learned).toEqual([
			{ kind: 'awake', hour: 3, with: [0], taker: 0 }
		]);
		expect(diceSeatView(seen, 3).learned).toEqual([
			{ kind: 'awake', hour: 5, with: [] },
			{ kind: 'peeked', seat: 0, dice: [3] }
		]);
		expect(diceSeatView(seen, 4).learned).toContainEqual({ kind: 'follower', knows: [0] });
	});

	it('at 4 players a Farmhand chooses which die’s hour to wake at', () => {
		const four = table(
			['thief', 'farmhand', 'farmhand', 'farmhand'],
			[
				[1, 2],
				[3, 4],
				[5, 5],
				[2, 6]
			]
		);
		expect(diceSeatView(four, 1).chooseHour).toEqual([3, 4]);
		expect(diceAct(four, 1, { type: 'night' }, NOW)).toBe('hour');
		expect(diceAct(four, 1, { type: 'night', hour: 2 }, NOW)).toBe('hour');
		const chose = play(four, [[1, { type: 'night', hour: 4 }]]);
		expect(diceSeatView(chose, 1).hours).toEqual([4]);
	});
});

describe('the day', () => {
	const five = table(['thief', 'farmhand', 'farmhand', 'farmhand', 'farmhand'], [3, 3, 1, 2, 4]);
	const day = learn(night(five));

	it('starts the clock, and each votes for another player', () => {
		expect(day.phase).toBe('day');
		expect(diceTableView(day, NOW).clock).toEqual({ left: 60_000, running: true });
		expect(diceAct(day, 2, { type: 'vote', seat: 2 }, NOW)).toBe('target');
		const one = play(day, [[2, { type: 'vote', seat: 0 }]]);
		expect(diceTableView(one, NOW).voted).toEqual([false, false, true, false, false]);
		expect(nightWaitingOn(one)).toEqual([0, 1, 3, 4]);
	});

	it('every card tied for the most is shown, one vote each too', () => {
		const end = play(day, [
			[0, { type: 'vote', seat: 1 }],
			[1, { type: 'vote', seat: 2 }],
			[2, { type: 'vote', seat: 3 }],
			[3, { type: 'vote', seat: 4 }],
			[4, { type: 'vote', seat: 0 }]
		]);
		const view = diceTableView(end, NOW);
		expect(view.end?.most).toEqual([0, 1, 2, 3, 4]);
		expect(view.end?.result.sides).toEqual(['farmhands']);
	});

	it('the Thief and the Follower win when the Thief is not among the most votes', () => {
		const end = play(day, [
			[0, { type: 'vote', seat: 2 }],
			[1, { type: 'vote', seat: 2 }],
			[2, { type: 'vote', seat: 0 }],
			[3, { type: 'vote', seat: 2 }],
			[4, { type: 'vote', seat: 1 }]
		]);
		const view = diceTableView(end, NOW);
		expect(view.end?.most).toEqual([2]);
		expect(view.end?.followers).toEqual([1]);
		expect(view.end?.result).toEqual({ sides: ['thief'], roles: [], winners: [0, 1] });
	});
});

describe('in the room', () => {
	it('checks the setup and the moves as they arrive', () => {
		expect(parseDiceSetup(RULES, { optional: [], clockSeconds: 120 }, 5)).toEqual({
			optional: [],
			clockSeconds: 120
		});
		expect(parseDiceSetup(RULES, { optional: ['patsy'] }, 5)).toBeNull();
		expect(parseDiceSetup(RULES, { optional: [] }, 9)).toBeNull();
		expect(
			parseDiceAction(RULES, { type: 'night', followers: [1, 2, 3, 4, 5, 6, 7, 0, 1] })
		).toBeNull();
		expect(parseDiceAction(RULES, { type: 'night', hour: 'six' })).toBeNull();
		expect(parseDiceAction(RULES, { type: 'vote', seat: 2 })).toEqual({ type: 'vote', seat: 2 });
	});
});
