/**
 * Cheese Thief on each player's own device: every move checked, each phone seeing only its own
 * seat. Rules as https://rulespal.com/cheese-thief/rulebook gives them: "everyone points
 * simultaneously to another player of their choice", and "If more than one player receives
 * the highest number of votes, all their cards are revealed".
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	cheeseAct,
	cheeseSeatView,
	cheeseTableView,
	cheeseWaitingOn,
	parseCheeseAction,
	parseCheeseSetup,
	type CheeseAction
} from './cheese-party.ts';
import type { CheeseGame, CheeseRole } from './cheese-thief.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay'];
const NOW = 1_000_000;

function table(roles: CheeseRole[], dice: (number | number[])[]): CheeseGame {
	return {
		format: 1,
		players: NAMES.slice(0, roles.length),
		roles,
		dice: dice.map((d) => (Array.isArray(d) ? d : [d])),
		choices: roles.map(() => ({})),
		phase: 'night',
		done: roles.map(() => false),
		clock: { left: 60_000 }
	};
}

function play(game: CheeseGame, moves: [Actor, CheeseAction][]): CheeseGame {
	return moves.reduce((g, [by, action]) => {
		const next = cheeseAct(g, by, action, NOW);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, game);
}

const night = (game: CheeseGame, extra: Partial<Record<number, CheeseAction>> = {}) =>
	play(
		game,
		game.players.map((_, s): [Actor, CheeseAction] => [s, extra[s] ?? { type: 'night' }])
	);
const learn = (game: CheeseGame) =>
	play(
		game,
		game.players.map((_, s): [Actor, CheeseAction] => [s, { type: 'done' }])
	);

describe('the night, each on their own device', () => {
	// 6 players: the Thief at 3 with Cal, Dee alone at 5.
	const six = table(
		['thief', 'sleepyhead', 'sleepyhead', 'sleepyhead', 'sleepyhead', 'sleepyhead'],
		[3, 1, 3, 5, 1, 2]
	);

	it('a phone sees its own role and die, and its own choices only', () => {
		expect(cheeseSeatView(six, 3)).toEqual({
			seat: 3,
			role: 'sleepyhead',
			dice: [5],
			done: false,
			hours: [5],
			peek: [0, 1, 2, 4, 5]
		});
		expect(cheeseSeatView(six, 0).followers).toEqual({ seats: [1, 2, 3, 4, 5], count: 1 });
		expect(JSON.stringify(cheeseSeatView(six, 1))).not.toContain('thief');
		expect(cheeseTableView(six, NOW).end).toBeUndefined();
	});

	it('refuses choices the role does not have', () => {
		expect(cheeseAct(six, 1, { type: 'night', peek: 0 }, NOW)).toBe('peek');
		expect(cheeseAct(six, 0, { type: 'night' }, NOW)).toBe('followers');
		expect(cheeseAct(six, 0, { type: 'night', followers: [0] }, NOW)).toBe('followers');
		expect(cheeseAct(six, 1, { type: 'night', followers: [2] }, NOW)).toBe('followers');
		expect(cheeseAct(six, 1, { type: 'night', hour: 1 }, NOW)).toBe('hour');
		expect(cheeseAct(six, 1, { type: 'done' }, NOW)).toBe('phase');
	});

	it('everyone chooses at once, then each sees what they saw', () => {
		const seen = night(six, {
			0: { type: 'night', followers: [4] },
			3: { type: 'night', peek: 0 }
		});
		expect(seen.phase).toBe('learn');
		expect(cheeseSeatView(seen, 2).learned).toEqual([
			{ kind: 'awake', hour: 3, with: [0], thief: 0 }
		]);
		expect(cheeseSeatView(seen, 3).learned).toEqual([
			{ kind: 'awake', hour: 5, with: [] },
			{ kind: 'peeked', seat: 0, dice: [3] }
		]);
		expect(cheeseSeatView(seen, 4).learned).toContainEqual({ kind: 'follower', knows: [0] });
	});

	it('at 4 players a Sleepyhead chooses which die’s hour to wake at', () => {
		const four = table(
			['thief', 'sleepyhead', 'sleepyhead', 'sleepyhead'],
			[
				[1, 2],
				[3, 4],
				[5, 5],
				[2, 6]
			]
		);
		expect(cheeseSeatView(four, 1).chooseHour).toEqual([3, 4]);
		expect(cheeseAct(four, 1, { type: 'night' }, NOW)).toBe('hour');
		expect(cheeseAct(four, 1, { type: 'night', hour: 2 }, NOW)).toBe('hour');
		const chose = play(four, [[1, { type: 'night', hour: 4 }]]);
		expect(cheeseSeatView(chose, 1).hours).toEqual([4]);
	});
});

describe('the day', () => {
	const five = table(
		['thief', 'sleepyhead', 'sleepyhead', 'sleepyhead', 'sleepyhead'],
		[3, 3, 1, 2, 4]
	);
	const day = learn(night(five));

	it('starts the clock, and each votes for another player', () => {
		expect(day.phase).toBe('day');
		expect(cheeseTableView(day, NOW).clock).toEqual({ left: 60_000, running: true });
		expect(cheeseAct(day, 2, { type: 'vote', seat: 2 }, NOW)).toBe('target');
		const one = play(day, [[2, { type: 'vote', seat: 0 }]]);
		expect(cheeseTableView(one, NOW).voted).toEqual([false, false, true, false, false]);
		expect(cheeseWaitingOn(one)).toEqual([0, 1, 3, 4]);
	});

	it('every card tied for the most is shown, one vote each too', () => {
		const end = play(day, [
			[0, { type: 'vote', seat: 1 }],
			[1, { type: 'vote', seat: 2 }],
			[2, { type: 'vote', seat: 3 }],
			[3, { type: 'vote', seat: 4 }],
			[4, { type: 'vote', seat: 0 }]
		]);
		const view = cheeseTableView(end, NOW);
		expect(view.end?.most).toEqual([0, 1, 2, 3, 4]);
		expect(view.end?.result.side).toBe('sleepyheads');
	});

	it('the Thief and the Follower win when the Thief is not among the most votes', () => {
		const end = play(day, [
			[0, { type: 'vote', seat: 2 }],
			[1, { type: 'vote', seat: 2 }],
			[2, { type: 'vote', seat: 0 }],
			[3, { type: 'vote', seat: 2 }],
			[4, { type: 'vote', seat: 1 }]
		]);
		const view = cheeseTableView(end, NOW);
		expect(view.end?.most).toEqual([2]);
		expect(view.end?.followers).toEqual([1]);
		expect(view.end?.result).toEqual({ side: 'thief', winners: [0, 1] });
	});
});

describe('in the room', () => {
	it('checks the setup and the moves as they arrive', () => {
		expect(parseCheeseSetup({ fallMouse: false, clockSeconds: 120 }, 5)).toEqual({
			fallMouse: false,
			clockSeconds: 120
		});
		expect(parseCheeseSetup({ fallMouse: true }, 5)).toBeNull();
		expect(parseCheeseSetup({ fallMouse: false }, 9)).toBeNull();
		expect(parseCheeseAction({ type: 'night', followers: [1, 2, 3] })).toBeNull();
		expect(parseCheeseAction({ type: 'night', hour: 'six' })).toBeNull();
		expect(parseCheeseAction({ type: 'vote', seat: 2 })).toEqual({ type: 'vote', seat: 2 });
	});
});
