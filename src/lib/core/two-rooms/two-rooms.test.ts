import { describe, expect, it } from 'vitest';
import {
	act,
	deck,
	inRoom,
	parseAction,
	parseSetup,
	results,
	defaultSeconds,
	hostagePlan,
	seatView,
	start,
	tableView,
	waitingOn,
	type RoomIndex,
	type TwoRoomsAction,
	type TwoRoomsState
} from './two-rooms.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
/** The same "random" every time: the deal and the rooms come out in a known order. */
const fixed = () => 0;
const THREE = { rounds: 3 as const, extras: [] as string[], seconds: [180, 120, 60] };

function ok(state: TwoRoomsState | string): TwoRoomsState {
	if (typeof state === 'string') throw new Error(`refused: ${state}`);
	return state;
}

/** A game with a known deal: seat i holds cards[i] and sits in rooms[i]. */
function game(cards: string[], rooms: RoomIndex[]): TwoRoomsState {
	const base = start(THREE, NAMES.slice(0, cards.length), fixed);
	return { ...base, cards, rooms };
}

describe('deck', () => {
	it('deals President, Bomber and even teams, with a Gambler for an odd count', () => {
		expect(deck(8, []).sort()).toEqual(
			['president', 'bomber', 'blue', 'blue', 'blue', 'red', 'red', 'red'].sort()
		);
		expect(deck(9, [])).toContain('gambler');
		expect(deck(9, ['intern']).filter((c) => c === 'gambler')).toEqual([]);
	});
});

describe('rounds', () => {
	it('follows the rulebook chart for three rounds', () => {
		expect(defaultSeconds(3)).toEqual([180, 120, 60]);
		expect(hostagePlan(8, 3)).toEqual([1, 1, 1]);
		expect(hostagePlan(11, 3)).toEqual([2, 1, 1]);
		expect(hostagePlan(22, 3)).toEqual([3, 2, 1]);
	});

	it('has five rounds only past ten players', () => {
		const five = { rounds: 5, extras: [], seconds: defaultSeconds(5) };
		expect(parseSetup(five, 10)).toBeNull();
		expect(parseSetup(five, 12)).toEqual(five);
		expect(defaultSeconds(5)).toEqual([300, 240, 180, 120, 60]);
		expect(hostagePlan(12, 5)).toEqual([2, 2, 1, 1, 1]);
	});

	it('takes any round lengths the host sets, a whole number of seconds each', () => {
		const setup = { rounds: 3 as const, extras: [], seconds: [45, 600, 90] };
		expect(parseSetup(setup, 8)).toEqual(setup);
		expect(start(setup, NAMES.slice(0, 8), Math.random).clock).toEqual({ left: 45_000 });
		expect(parseSetup({ ...setup, seconds: [45, 600] }, 8)).toBeNull();
		expect(parseSetup({ ...setup, seconds: [45, 600, 1.5] }, 8)).toBeNull();
		expect(parseSetup({ ...setup, seconds: [0, 600, 90] }, 8)).toBeNull();
	});

	it('keeps unknown extras out and needs six players', () => {
		expect(parseSetup({ ...THREE, extras: ['intern', 'nobody'] }, 8)).toEqual({
			...THREE,
			extras: ['intern']
		});
		expect(parseSetup(THREE, 5)).toBeNull();
	});
});

describe('start', () => {
	it('splits the table into two rooms as evenly as it goes', () => {
		const state = start(THREE, NAMES.slice(0, 7), Math.random);
		const sizes = [inRoom(state, 0).length, inRoom(state, 1).length].sort();
		expect(sizes).toEqual([3, 4]);
		expect(state.phase).toBe('ready');
	});
});

describe('a round', () => {
	const rooms: RoomIndex[] = [0, 0, 0, 0, 1, 1, 1, 1];
	const cards = ['president', 'blue', 'red', 'blue', 'bomber', 'red', 'blue', 'red'];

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
		expect(waitingOn(state)).toEqual([1, 5]);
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

describe('the end', () => {
	function finish(state: TwoRoomsState): TwoRoomsState {
		return { ...state, round: state.seconds.length, phase: 'done' };
	}

	it('gives Red the win when the Bomber ends with the President', () => {
		const state = finish(
			game(['president', 'bomber', 'blue', 'red', 'blue', 'red'], [0, 0, 1, 1, 0, 1])
		);
		expect(tableView(state, 0).winner).toBe('red');
		expect(results(state)).toEqual([false, true, false, true, false, true]);
	});

	it('scores the grey cards by where they end and what they said', () => {
		const cards = ['president', 'bomber', 'blue', 'red', 'intern', 'rival', 'survivor', 'gambler'];
		let state = game(cards, [0, 1, 0, 1, 0, 0, 0, 1]);
		state = { ...state, phase: 'predict' };
		expect(waitingOn(state)).toEqual([7]);
		expect(act(state, 0, { type: 'predict', team: 'red' }, 0)).toBe('card');
		state = ok(act(state, 7, { type: 'predict', team: 'blue' }, 0));
		expect(state.phase).toBe('done');
		const won = results(state);
		expect(tableView(state, 0).winner).toBe('blue');
		// Intern with the President; Rival is with them too, so loses; Survivor away from the
		// Bomber; Gambler said Blue.
		expect(won.slice(4)).toEqual([true, false, true, true]);
	});
});

describe('views', () => {
	it('shows each seat its own card only, and every card at the end', () => {
		const state = game(['president', 'bomber', 'blue', 'red', 'blue', 'red'], [0, 1, 0, 1, 0, 1]);
		expect(seatView(state, 1)).toMatchObject({ card: 'bomber', team: 'red', room: 1 });
		expect(JSON.stringify(tableView(state, 0))).not.toContain('bomber');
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
		expect(parseAction({ type: 'predict', team: 'grey' })).toBeNull();
		expect(parseAction('begin')).toBeNull();
	});
});
