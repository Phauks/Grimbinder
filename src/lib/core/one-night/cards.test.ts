/**
 * A night of cards: the setup, the two rounds and saved games. What each role does, and who wins,
 * is checked by the game's own tests (data/ruleset/one-night.tests.json).
 */
import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { dayClock, MAX_CLOCK_SECONDS, withClock } from './day-clock.ts';
import { describe, expect, it } from 'vitest';
import {
	cardCount,
	CARDS_FORMAT,
	readCards,
	setupProblem,
	startCards,
	type CardGame
} from './cards.ts';
import { nextTurn, roundFinished as finished } from './night.ts';

const RULES = nightRules('before-sunup');
const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo'];

/** A game dealt exactly `seats` to the players, then `centre`, in its first pass. */
function dealt(seats: string[], centre: string[] = ['settler', 'settler', 'settler']) {
	return {
		format: CARDS_FORMAT,
		game: 'before-sunup',
		rules: RULES,
		players: NAMES.slice(0, seats.length),
		dealt: [...seats, ...centre].map((role) => ({ role })),
		choices: seats.map(() => ({})),
		phase: 'night',
		done: seats.map(() => false)
	} as CardGame;
}

describe('setup', () => {
	it('needs players enough, each named once', () => {
		expect(setupProblem(RULES, { players: ['A', 'B'], cards: { settler: 3, outlaw: 2 } })).toBe(
			'players'
		);
		expect(setupProblem(RULES, { players: ['A', 'a', 'B'], cards: {} })).toBe('names');
	});
	it('deals every card: one each, three in the centre', () => {
		const cards = { outlaw: 2, tracker: 1, pickpocket: 1, 'card-sharp': 1, settler: 3 } as const;
		const game = startCards(RULES, { players: NAMES.slice(0, 5), cards });
		expect(game.dealt).toHaveLength(cardCount(RULES, cards));
		expect(game.phase).toBe('night');
	});
});

describe('the night', () => {
	it('two rounds, everyone finishing each in any order, then the day', () => {
		let game = dealt(['settler', 'outlaw', 'tracker']);
		expect(nextTurn(game)).toBe(0);
		for (const seat of [2, 0, 2]) game = finished(game, seat);
		expect(game.phase).toBe('night');
		expect(nextTurn(game)).toBe(1);
		game = finished(game, 1);
		expect(game.phase).toBe('learn');
		for (const seat of [0, 1, 2]) game = finished(game, seat);
		expect(game.phase).toBe('day');
		expect(finished(game, 0)).toBe(game);
	});
});

it('reads a saved game of this format only', () => {
	const game = dealt(['settler', 'outlaw', 'tracker']);
	expect(readCards(JSON.parse(JSON.stringify(game)))).toEqual(game);
	expect(readCards({ ...game, format: 0 })).toBeUndefined();
	expect(readCards(null)).toBeUndefined();
});

describe('day clock', () => {
	it('is any length the host sets, and none at 0', () => {
		expect(dayClock(95)).toEqual({ left: 95_000 });
		expect(dayClock(0)).toBeUndefined();
		expect(dayClock(undefined)).toBeUndefined();
		expect(dayClock(MAX_CLOCK_SECONDS + 10)).toEqual({ left: MAX_CLOCK_SECONDS * 1000 });
	});

	it('starts and stops, keeping the time left', () => {
		const game = { clock: { left: 60_000 } };
		const running = withClock(game, true, 1_000);
		expect(running.clock).toEqual({ left: 60_000, since: 1_000 });
		expect(withClock(running, false, 11_000).clock).toEqual({ left: 50_000 });
		expect(withClock({}, true, 0)).toEqual({});
	});
});
