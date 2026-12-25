import { roomsRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import {
	inRoom,
	roomsParty,
	type RoomIndex,
	type TwoRoomsAction,
	type TwoRoomsState
} from './two-rooms.ts';

/**
 * How a game of two rooms moves on. What Two Cabins itself deals, sends and counts as a
 * win is in its own tests (`data/ruleset/two-rooms.tests.json`).
 */
const {
	act: play,
	parseAction,
	parseSetup,
	seatView,
	start,
	tableView,
	waitingOn
} = roomsParty(roomsRules());
const act = (state: TwoRoomsState, by: number | 'host', action: TwoRoomsAction, now: number) =>
	play(state, by, action, Math.random, now);
const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
/** The same "random" every time: the deal and the rooms come out in a known order. */
const fixed = () => 0;
const THREE = { rounds: 3, extras: [] as string[], seconds: [180, 120, 60] };

function ok(state: TwoRoomsState | string): TwoRoomsState {
	if (typeof state === 'string') throw new Error(`refused: ${state}`);
	return state;
}

/** A game with a known deal: seat i holds cards[i] and sits in rooms[i]. */
function game(cards: string[], rooms: RoomIndex[]): TwoRoomsState {
	const base = start(THREE, NAMES.slice(0, cards.length), fixed, 0);
	return { ...base, cards, rooms };
}

describe('setup', () => {
	it('takes any round lengths the host sets, a whole number of seconds each', () => {
		const setup = { rounds: 3, extras: [], seconds: [45, 600, 90] };
		expect(parseSetup(setup, 8)).toEqual(setup);
		expect(start(setup, NAMES.slice(0, 8), Math.random, 0).clock).toEqual({ left: 45_000 });
		expect(parseSetup({ ...setup, seconds: [45, 600] }, 8)).toBeNull();
		expect(parseSetup({ ...setup, seconds: [45, 600, 1.5] }, 8)).toBeNull();
		expect(parseSetup({ ...setup, seconds: [0, 600, 90] }, 8)).toBeNull();
	});

	it('keeps unknown extras out and needs six players', () => {
		expect(parseSetup({ ...THREE, extras: ['deputy', 'nobody'] }, 8)).toEqual({
			...THREE,
			extras: ['deputy']
		});
		expect(parseSetup(THREE, 5)).toBeNull();
	});

	it('takes the rounds the game has, with enough players for them', () => {
		const five = { rounds: 5, extras: [], seconds: [300, 240, 180, 120, 60] };
		expect(parseSetup(five, 10)).toBeNull();
		expect(parseSetup(five, 12)).toEqual(five);
		expect(parseSetup({ rounds: 4, extras: [], seconds: [60, 60, 60, 60] }, 12)).toBeNull();
	});
});

describe('start', () => {
	it('splits the table into two rooms as evenly as it goes', () => {
		const state = start(THREE, NAMES.slice(0, 7), Math.random, 0);
		const sizes = [inRoom(state, 0).length, inRoom(state, 1).length].sort();
		expect(sizes).toEqual([3, 4]);
		expect(state.phase).toBe('ready');
	});
});

describe('a round', () => {
	const rooms: RoomIndex[] = [0, 0, 0, 0, 1, 1, 1, 1];
	const cards = ['mayor', 'blue', 'red', 'blue', 'dynamiter', 'red', 'blue', 'red'];

	it('lets another player name a room leader, never themselves', () => {
		const state = game(cards, rooms);
		expect(act(state, 0, { type: 'appoint', seat: 0 }, 0)).toBe('target');
		expect(act(state, 0, { type: 'appoint', seat: 4 }, 0)).toBe('target');
		const led = ok(act(state, 0, { type: 'appoint', seat: 1 }, 0));
		expect(led.leaders).toEqual([1, null]);
		expect(act(led, 2, { type: 'appoint', seat: 3 }, 0)).toBe('led');
	});

	it('changes leader when more than half the room points at one player', () => {
		let state = ok(act(game(cards, rooms), 'host', { type: 'begin' }, 0));
		state = ok(act(state, 0, { type: 'appoint', seat: 1 }, 1));
		state = ok(act(state, 0, { type: 'point', seat: 2 }, 2));
		state = ok(act(state, 3, { type: 'point', seat: 2 }, 3));
		expect(state.leaders[0]).toBe(1);
		state = ok(act(state, 2, { type: 'point', seat: 2 }, 4));
		expect(state.leaders[0]).toBe(2);
		expect(state.points.slice(0, 4)).toEqual([null, null, null, null]);
	});

	it('ends only when the clock has run out', () => {
		const state = ok(act(game(cards, rooms), 'host', { type: 'begin' }, 0));
		expect(act(state, 0, { type: 'time-up' }, 60_000)).toBe('early');
		expect(ok(act(state, 0, { type: 'time-up' }, 180_000)).phase).toBe('pick');
	});

	it('swaps the hostages once both leaders pick and send, then starts the next clock', () => {
		let state = ok(act(game(cards, rooms), 'host', { type: 'begin' }, 0));
		state = ok(act(state, 0, { type: 'appoint', seat: 1 }, 0));
		state = ok(act(state, 4, { type: 'appoint', seat: 5 }, 0));
		state = ok(act(state, 0, { type: 'time-up' }, 180_000));
		expect(waitingOn(state, 0)).toEqual([1, 5]);
		expect(act(state, 0, { type: 'hostages', seats: [2] }, 0)).toBe('leader');
		expect(act(state, 1, { type: 'hostages', seats: [1] }, 0)).toBe('target');
		expect(act(state, 1, { type: 'hostages', seats: [2, 3] }, 0)).toBe('target');
		state = ok(act(state, 1, { type: 'hostages', seats: [2] }, 0));
		// Room 2 can't see Room 1's pick until both have picked.
		expect(tableView(state, 0).picks).toBeUndefined();
		state = ok(act(state, 5, { type: 'hostages', seats: [6] }, 0));
		expect(state.phase).toBe('swap');
		expect(tableView(state, 0).picks).toEqual([[2], [6]]);
		state = ok(act(state, 1, { type: 'send' }, 0));
		state = ok(act(state, 5, { type: 'send' }, 200_000));
		expect(state.rooms[2]).toBe(1);
		expect(state.rooms[6]).toBe(0);
		expect(state.round).toBe(1);
		expect(state.clock).toEqual({ left: 120_000, since: 200_000 });
	});
});

describe('views', () => {
	it('shows each seat its own card only, and every card at the end', () => {
		const state = game(['mayor', 'dynamiter', 'blue', 'red', 'blue', 'red'], [0, 1, 0, 1, 0, 1]);
		expect(seatView(state, 1, 0)).toMatchObject({ card: 'dynamiter', team: 'red', room: 1 });
		expect(JSON.stringify(tableView(state, 0))).not.toContain('dynamiter');
		expect(tableView({ ...state, phase: 'done' }, 0).cards).toEqual(state.cards);
	});
});

describe('parseAction', () => {
	it('takes known moves and drops the rest', () => {
		const sent: unknown[] = [
			{ type: 'begin' },
			{ type: 'point', seat: null },
			{ type: 'hostages', seats: [1, 2] },
			{ type: 'predict', team: 'none' }
		];
		for (const action of sent) expect(parseAction(action)).toEqual(action as TwoRoomsAction);
		expect(parseAction({ type: 'hostages', seats: 'all' })).toBeNull();
		expect(parseAction({ type: 'predict', team: 3 })).toBeNull();
		expect(parseAction('begin')).toBeNull();
	});
});
