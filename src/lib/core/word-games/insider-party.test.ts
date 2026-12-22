/**
 * Insider on each player's own device: every move checked, the clock kept by the room, and each
 * device sent only its own card. The votes are https://rulespal.com/insider/rulebook's; the
 * rest of its rules are tested in insider.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	INSIDER_PARTY,
	insiderAct,
	insiderSeatView,
	insiderTableView,
	insiderWaitingOn,
	parseInsiderAction,
	parseInsiderSetup,
	type InsiderAction,
	type InsiderTable
} from './insider-party.ts';
import { OWN_WORDS } from './table.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const SETUP = { list: OWN_WORDS, ownWords: ['Piano'], seconds: 300 };
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};
const none = () => 0;

/** Alex (seat 0) the Master, Cal (seat 2) the Insider, the word Piano. */
const table = () => INSIDER_PARTY.start(SETUP, NAMES, sequence(0, 0, 0.3), 0);

function play(start: InsiderTable, moves: [Actor, InsiderAction][], now = 0): InsiderTable {
	return moves.reduce((t, [by, action]) => {
		const next = insiderAct(t, by, action, none, now);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = () =>
	play(
		table(),
		NAMES.map((_, seat): [Actor, InsiderAction] => [seat, { type: 'seen' }])
	);
const refused = (t: InsiderTable, by: Actor, action: InsiderAction, now = 0) =>
	insiderAct(t, by, action, none, now);
const judge = (t: InsiderTable, votes: Record<number, boolean>) =>
	play(
		t,
		Object.entries(votes).map(([seat, yes]): [Actor, InsiderAction] => [
			Number(seat),
			{ type: 'judge', yes }
		])
	);
const point = (t: InsiderTable, at: number[]) =>
	play(
		t,
		at.map((seat, by): [Actor, InsiderAction] => [by, { type: 'point', seat }])
	);
/** Bea (seat 1) finds the word, and the table says she is not the Insider. */
const cleared = () =>
	judge(play(looked(), [[0, { type: 'found', seat: 1 }]]), {
		0: false,
		2: true,
		3: false,
		4: false
	});

describe('Insider on own devices', () => {
	it('sends the word to the Master and the Insider only', () => {
		const t = looked();
		expect(insiderSeatView(t, 0).card).toEqual({ role: 'master', word: 'Piano' });
		expect(insiderSeatView(t, 2).card).toEqual({ role: 'insider', word: 'Piano' });
		expect(insiderSeatView(t, 1).card).toEqual({ role: 'common' });
		expect(JSON.stringify(insiderTableView(t, 0))).not.toMatch(/Piano|insider/);
	});

	it('runs the clock once everyone has looked, and loses the round when it is out', () => {
		expect(insiderWaitingOn(table())).toEqual([0, 1, 2, 3, 4]);
		const t = looked();
		expect(insiderTableView(t, 100_000).clock).toEqual({ left: 200_000, running: true });
		expect(refused(t, 1, { type: 'time' }, 200_000)).toBe('time');
		const lost = play(t, [[1, { type: 'time' }]], 300_000);
		expect(insiderTableView(lost, 0).end).toEqual({
			outcome: 'lost',
			insider: 2,
			word: 'Piano'
		});
	});

	it('takes who found the word from the Master alone', () => {
		const t = looked();
		expect(refused(t, 1, { type: 'found', seat: 1 })).toBe('seat');
		expect(refused(t, 0, { type: 'found', seat: 0 })).toBe('seat');
		const after = play(t, [[0, { type: 'found', seat: 1 }]], 60_000);
		expect(insiderTableView(after, 90_000)).toMatchObject({
			phase: 'guesser',
			guesser: 1,
			voters: 4,
			clock: { left: 240_000, running: false }
		});
		expect(insiderWaitingOn(after)).toEqual([0, 2, 3, 4]);
		expect(refused(after, 1, { type: 'judge', yes: false })).toBe('seat');
	});

	it('counts a tied first vote as not most', () => {
		const found = play(looked(), [[0, { type: 'found', seat: 2 }]]);
		const tied = judge(found, { 0: true, 1: true, 3: false, 4: false });
		expect(insiderTableView(tied, 0).end?.outcome).toBe('escaped');
		const most = judge(found, { 0: true, 1: true, 3: true, 4: false });
		expect(insiderTableView(most, 0).end?.outcome).toBe('caught');
	});

	it('then has everyone point, never at themselves, the Master or the finder', () => {
		const t = cleared();
		expect(insiderTableView(t, 0)).toMatchObject({ phase: 'point', offered: [2, 3, 4], cast: 0 });
		expect(refused(t, 2, { type: 'point', seat: 2 })).toBe('seat');
		expect(refused(t, 2, { type: 'point', seat: 1 })).toBe('seat');
		expect(insiderTableView(point(t, [2, 2, 3, 2, 3]), 0).end?.outcome).toBe('caught');
		expect(insiderTableView(point(t, [3, 3, 3, 2, 2]), 0).end?.outcome).toBe('escaped');
	});

	it('lets the finder decide a tie, between those tied', () => {
		const t = point(cleared(), [4, 3, 3, 2, 2]);
		const view = insiderTableView(t, 0);
		expect(view).toMatchObject({ tied: true, offered: [2, 3] });
		expect(insiderWaitingOn(t)).toEqual([1]);
		expect(refused(t, 0, { type: 'point', seat: 2 })).toBe('seat');
		expect(refused(t, 1, { type: 'point', seat: 4 })).toBe('seat');
		const decided = play(t, [[1, { type: 'point', seat: 2 }]]);
		expect(insiderTableView(decided, 0).end?.outcome).toBe('caught');
	});

	it('lets the host go on without someone, and deal the next round to a new Master', () => {
		let t = play(table(), [['host', { type: 'skip' }]]);
		expect(insiderTableView(t, 0).phase).toBe('ask');
		expect(refused(t, 'host', { type: 'skip' })).toBe('phase');
		t = play(t, [
			['host', { type: 'clock', run: false }],
			[0, { type: 'found', seat: 1 }],
			['host', { type: 'skip' }],
			['host', { type: 'skip' }]
		]);
		expect(insiderTableView(t, 0)).toMatchObject({ phase: 'point', tied: true });
		t = play(t, [
			['host', { type: 'skip' }],
			['host', { type: 'next' }]
		]);
		expect(insiderTableView(t, 0)).toMatchObject({ phase: 'deal', master: 1, seen: [], cast: 0 });
	});

	it('reads actions and setups off a device, and drops anything else', () => {
		expect(parseInsiderAction({ type: 'judge', yes: true })).toEqual({ type: 'judge', yes: true });
		expect(parseInsiderAction({ type: 'judge' })).toBeNull();
		expect(parseInsiderAction({ type: 'found', seat: '1' })).toBeNull();
		expect(parseInsiderAction({ type: 'cheat' })).toBeNull();
		expect(parseInsiderSetup(SETUP, 5)).toEqual(SETUP);
		expect(parseInsiderSetup(SETUP, 3)).toBeNull();
		expect(parseInsiderSetup({ ...SETUP, seconds: 0 }, 5)).toBeNull();
	});
});
