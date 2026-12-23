/**
 * Before Sunup on each player's own device: every move checked, each phone seeing only its own
 * seat. Rules as https://rulespal.com/one-night-ultimate-werewolf/rulebook and its FAQ give
 * them; no one votes for themselves ("Voting means pointing at another player",
 * https://rulespal.com/one-night-ultimate-werewolf/faq/vote-for-yourself-tanner).
 */
import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import { startParty, partyAct, partyPlayerView } from '../sync/room-party.ts';
import type { RoomState } from '../sync/room.ts';
import { CARDS_FORMAT, type CardGame } from './cards.ts';
import {
	cardAct,
	cardSeatView,
	cardTableView,
	parseCardSetup,
	type CardAction
} from './cards-party.ts';
import { nightWaitingOn } from './table-day.ts';
import { mostVoted, seatNames } from './table-votes.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const NOW = 1_000_000;

function dealt(seats: string[], centre: string[] = ['settler', 'settler', 'settler']): CardGame {
	return {
		format: CARDS_FORMAT,
		game: 'before-sunup',
		rules: nightRules('before-sunup'),
		players: NAMES.slice(0, seats.length),
		dealt: [...seats, ...centre].map((role) => ({ role })),
		choices: seats.map(() => ({})),
		phase: 'night',
		done: seats.map(() => false),
		clock: { left: 60_000 }
	};
}

/** Each move in turn, failing the test on any refusal. */
function play(game: CardGame, moves: [Actor, CardAction][]): CardGame {
	return moves.reduce((g, [by, action]) => {
		const next = cardAct(g, by, action, NOW);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, game);
}

describe('the night, each on their own device', () => {
	const tracker = dealt(['outlaw', 'tracker', 'pickpocket', 'settler']);

	it('a phone sees its own card and its own swap, nothing of anyone else', () => {
		const view = cardSeatView(tracker, 2);
		expect(view).toEqual({
			seat: 2,
			card: 'pickpocket',
			role: 'pickpocket',
			done: false,
			move: { places: [0, 1, 3], count: 1, optional: true, with: 'player' }
		});
		expect(JSON.stringify(cardSeatView(tracker, 1))).not.toContain('outlaw');
	});

	it('the table sees the cards in the game, never where they lie, and how many are ready', () => {
		const table = cardTableView(play(tracker, [[3, { type: 'done' }]]), NOW);
		expect(table.deck).toEqual([
			'outlaw',
			'tracker',
			'pickpocket',
			'settler',
			'settler',
			'settler',
			'settler'
		]);
		expect(table.ready).toBe(1);
		expect(table.end).toBeUndefined();
		expect(nightWaitingOn(tracker)).toEqual([]);
	});

	it('refuses a move the card does not allow, or one made twice', () => {
		expect(cardAct(tracker, 0, { type: 'move', places: [1] }, NOW)).toBe('card');
		expect(cardAct(tracker, 2, { type: 'move', places: [2] }, NOW)).toBe('target');
		expect(cardAct(tracker, 2, { type: 'move', places: [4] }, NOW)).toBe('target');
		expect(cardAct(tracker, 2, { type: 'done' }, NOW)).toBe('choice');
		const robbed = play(tracker, [[2, { type: 'move', places: [0] }]]);
		expect(cardAct(robbed, 2, { type: 'move', places: [1] }, NOW)).toBe('phase');
		expect(cardAct(tracker, 1, { type: 'look', places: [0] }, NOW)).toBe('phase');
	});

	it('the Copycat copies first, then acts as what it copied', () => {
		const game = dealt(['copycat', 'card-sharp', 'tracker', 'settler']);
		expect(cardSeatView(game, 0).copy).toEqual([1, 2, 3]);
		expect(cardAct(game, 0, { type: 'move', places: [1, 2] }, NOW)).toBe('card');
		expect(cardAct(game, 0, { type: 'copy', seat: 0 }, NOW)).toBe('target');
		const copied = play(game, [[0, { type: 'copy', seat: 1 }]]);
		expect(cardSeatView(copied, 0)).toMatchObject({
			role: 'card-sharp',
			copied: 1,
			move: { count: 2 }
		});
		expect(cardAct(copied, 0, { type: 'done' }, NOW)).toBe('choice');
	});

	it('everyone acts at once; the swaps are made in wake order and each learns what they saw', () => {
		const game = play(tracker, [
			[3, { type: 'done' }],
			[2, { type: 'move', places: [0] }],
			[0, { type: 'done' }],
			[1, { type: 'done' }]
		]);
		expect(game.phase).toBe('learn');
		expect(cardSeatView(game, 2).learned).toEqual([{ kind: 'took', place: 0, role: 'outlaw' }]);
		expect(cardSeatView(game, 1).look).toEqual({ seats: [0, 2, 3], centre: 2, optional: false });
		expect(cardAct(game, 1, { type: 'done' }, NOW)).toBe('choice');
		expect(cardAct(game, 1, { type: 'look', places: [4] }, NOW)).toBe('target');
		const looked = play(game, [[1, { type: 'look', places: [2] }]]);
		// The Tracker looks before the Pickpocket's swap.
		expect(cardSeatView(looked, 1).learned).toEqual([
			{ kind: 'looked', cards: [{ place: 2, role: 'pickpocket' }] }
		]);
	});

	it('a lone Outlaw may look at one centre card, or none', () => {
		const game = play(tracker, [
			[0, { type: 'done' }],
			[1, { type: 'done' }],
			[2, { type: 'move', places: [] }],
			[3, { type: 'done' }]
		]);
		expect(cardSeatView(game, 0).look).toEqual({ seats: [], centre: 1, optional: true });
		expect(cardAct(game, 0, { type: 'look', places: [1] }, NOW)).toBe('target');
		expect(cardAct(game, 0, { type: 'look', places: [4, 5] }, NOW)).toBe('target');
		const none = play(game, [[0, { type: 'look', places: [] }]]);
		expect(cardSeatView(none, 0).look).toBeUndefined();
	});
});

/** Every seat through both rounds with nothing to choose, a lone Outlaw not looking. */
function toDay(game: CardGame): CardGame {
	const night: [Actor, CardAction][] = game.players.map((_, s) => [s, { type: 'done' }]);
	const learn = game.players.flatMap((_, s): [Actor, CardAction][] => [
		...(game.dealt[s].role === 'outlaw'
			? [[s, { type: 'look', places: [] }] as [Actor, CardAction]]
			: []),
		[s, { type: 'done' }]
	]);
	return play(play(game, night), learn);
}

describe('the day', () => {
	const villagers = dealt(['outlaw', 'settler', 'settler', 'settler']);

	it('starts the clock when the night ends, which only the host stops', () => {
		const day = toDay(villagers);
		expect(day.phase).toBe('day');
		expect(cardTableView(day, NOW + 5_000).clock).toEqual({ left: 55_000, running: true });
		expect(cardAct(day, 0, { type: 'clock', run: false }, NOW)).toBe('host');
		const stopped = play(day, [['host', { type: 'clock', run: false }]]);
		expect(cardTableView(stopped, NOW + 5_000).clock?.running).toBe(false);
	});

	it('each votes for another player; the table sees who has voted, never for whom', () => {
		const day = toDay(villagers);
		expect(cardAct(day, 1, { type: 'vote', seat: 1 }, NOW)).toBe('target');
		const one = play(day, [[1, { type: 'vote', seat: 0 }]]);
		expect(cardTableView(one, NOW).voted).toEqual([false, true, false, false]);
		expect(nightWaitingOn(one)).toEqual([0, 2, 3]);
		expect(JSON.stringify(cardSeatView(one, 2))).not.toContain('"vote"');
		expect(cardSeatView(one, 1).vote).toBe(0);
	});

	it('the last vote ends the game: the most votes die, everything is shown', () => {
		const end = play(toDay(villagers), [
			[0, { type: 'vote', seat: 1 }],
			[1, { type: 'vote', seat: 0 }],
			[2, { type: 'vote', seat: 0 }],
			[3, { type: 'vote', seat: 1 }]
		]);
		expect(end.phase).toBe('done');
		expect(end.out).toEqual([0, 1]);
		const table = cardTableView(end, NOW);
		expect(table.end?.result.sides).toEqual(['town']);
		expect(table.end?.votes).toEqual([1, 0, 0, 1]);
		expect(table.clock?.running).toBe(false);
	});

	it('no one dies when no player gets more than one vote', () => {
		expect(mostVoted([1, 2, 3, 0], 2)).toEqual([]);
		expect(mostVoted([1, 2, 3, null], 2)).toBeUndefined();
		expect(mostVoted([1, 0, 0, 1], 2)).toEqual([0, 1]);
	});

	it('the host may record the table’s vote by hand instead', () => {
		const end = play(toDay(villagers), [['host', { type: 'most', seats: [0] }]]);
		expect(end.out).toEqual([0]);
		expect(cardAct(toDay(villagers), 0, { type: 'most', seats: [0] }, NOW)).toBe('host');
	});

	it('a dead Quick Draw takes someone with them, on their own device', () => {
		const day = toDay(dealt(['quick-draw', 'outlaw', 'settler']));
		const shot = play(day, [
			[0, { type: 'vote', seat: 1 }],
			[1, { type: 'vote', seat: 0 }],
			[2, { type: 'vote', seat: 0 }]
		]);
		expect(shot.phase).toBe('takes');
		expect(cardSeatView(shot, 0).take).toEqual([1, 2]);
		expect(cardSeatView(shot, 1).take).toBeUndefined();
		expect(cardAct(shot, 2, { type: 'take', seat: 1 }, NOW)).toBe('phase');
		const end = play(shot, [[0, { type: 'take', seat: 1 }]]);
		expect(end.out).toEqual([0, 1]);
		expect(end.phase).toBe('done');
	});
});

describe('in the room', () => {
	it('checks the host’s setup for the players who joined', () => {
		const cards = { outlaw: 2, tracker: 1, pickpocket: 1, 'card-sharp': 1, settler: 1 };
		expect(parseCardSetup(nightRules('before-sunup'), { cards, clockSeconds: 300 }, 3)).toEqual({
			cards,
			clockSeconds: 300
		});
		expect(parseCardSetup(nightRules('before-sunup'), { cards }, 4)).toBeNull();
		expect(
			parseCardSetup(nightRules('before-sunup'), { cards: { ...cards, settler: -1 } }, 3)
		).toBeNull();
		expect(parseCardSetup(nightRules('before-sunup'), { cards: { outlaw: 9 } }, 6)).toBeNull();
	});

	it('names every seat once', () => {
		expect(seatNames(['Alex', ' alex ', '', 'Bea'])).toEqual(['Alex', 'alex 2', '3', 'Bea']);
	});

	it('the room sends each phone its own card only', () => {
		const members = ['m0', 'm1', 'm2'];
		const room = {
			members: members.map((memberId, i) => ({ memberId, name: NAMES[i] })),
			party: { kind: 'before-sunup', file: nightRules('before-sunup') }
		} as unknown as RoomState;
		const cards = { outlaw: 2, tracker: 1, pickpocket: 1, 'card-sharp': 1, settler: 1 };
		let i = 0;
		const random = () => [0.1, 0.7, 0.3, 0.9, 0.5, 0.2][i++ % 6];
		const started = startParty(room, { setup: { cards }, members }, 'g1', random, NOW);
		const game = started.party?.game?.state as CardGame;
		expect(game.players).toEqual(NAMES.slice(0, 3));
		const view = partyPlayerView(started, 'm1', NOW);
		expect(view?.mine).toEqual(cardSeatView(game, 1));
		const text = JSON.stringify(view);
		for (const seat of [0, 2]) expect(text).not.toContain(`"card":"${game.dealt[seat].role}"`);
		// A move the card doesn't allow changes nothing.
		const before = started.party?.game?.state;
		const after = partyAct(started, { memberId: 'm0' }, { type: 'vote', seat: 1 }, random, NOW);
		expect(after.party?.game?.state).toBe(before);
	});
});
