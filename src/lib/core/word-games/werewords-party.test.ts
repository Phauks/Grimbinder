/**
 * Werewords on each player's own device: every move checked, the clock kept by the room, and
 * each device sent only its own card. The rules are https://gamerules.com/rules/werewords/'s,
 * tested in werewords.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import { OWN_WORDS } from './table.ts';
import {
	parseWerewordsAction,
	parseWerewordsSetup,
	WEREWORDS_PARTY,
	werewordsAct,
	werewordsSeatView,
	werewordsTableView,
	werewordsWaitingOn,
	type WerewordsAction,
	type WerewordsTable
} from './werewords-party.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus'];
const SETUP = { list: OWN_WORDS, ownWords: ['Piano'], seconds: 240 };
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};
const none = () => 0;

/** Alex the Mayor, Bea (seat 1) the Seer, Cal and Dee (2 and 3) the werewolves; 7 players. */
const table = () => WEREWORDS_PARTY.start(SETUP, NAMES, sequence(0, 0, 0, 0.17, 0.2), 0);

function play(start: WerewordsTable, moves: [Actor, WerewordsAction][], now = 0): WerewordsTable {
	return moves.reduce((t, [by, action]) => {
		const next = werewordsAct(t, by, action, none, now);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = () =>
	play(
		table(),
		NAMES.map((_, seat): [Actor, WerewordsAction] => [seat, { type: 'seen' }])
	);
const refused = (t: WerewordsTable, by: Actor, action: WerewordsAction, now = 0) =>
	werewordsAct(t, by, action, none, now);
const vote = (t: WerewordsTable, at: Record<number, number>) =>
	play(
		t,
		Object.entries(at).map(([by, seat]): [Actor, WerewordsAction] => [
			Number(by),
			{ type: 'vote', seat }
		])
	);

describe('Werewords on own devices', () => {
	it('sends the word to the Mayor, the Seer and the werewolves only', () => {
		const t = looked();
		expect(werewordsSeatView(t, 0).card).toEqual({ role: 'villager', mayor: true, word: 'Piano' });
		expect(werewordsSeatView(t, 1).card).toMatchObject({ role: 'seer', word: 'Piano' });
		expect(werewordsSeatView(t, 2).card).toMatchObject({ role: 'werewolf', pack: [3] });
		expect(werewordsSeatView(t, 4).card).toEqual({ role: 'villager', mayor: false });
		const view = werewordsTableView(t, 0);
		expect(view.werewolves).toBeUndefined();
		expect(JSON.stringify(view)).not.toContain('Piano');
	});

	it('takes answers from the Mayor alone, and shows each to the table', () => {
		const t = play(looked(), [
			[0, { type: 'answer', answer: 'no' }],
			[0, { type: 'answer', answer: 'soClose' }]
		]);
		expect(werewordsTableView(t, 60_000)).toMatchObject({
			last: 'soClose',
			answers: { yesNo: 35, maybe: 10, soClose: 0 },
			clock: { left: 180_000, running: true }
		});
		expect(refused(t, 1, { type: 'answer', answer: 'yes' })).toBe('seat');
		expect(refused(t, 0, { type: 'answer', answer: 'soClose' })).toBe('answer');
		expect(refused(t, 1, { type: 'correct' })).toBe('seat');
	});

	it('has the werewolves name the Seer once the word is found; a tie names both', () => {
		const t = play(looked(), [[0, { type: 'correct' }]]);
		expect(werewordsTableView(t, 5000)).toMatchObject({
			phase: 'seer',
			werewolves: [2, 3],
			word: 'Piano',
			offered: [1, 4, 5, 6],
			voters: 2,
			hunt: { left: 10_000, running: true }
		});
		expect(werewordsWaitingOn(t)).toEqual([2, 3]);
		expect(refused(t, 4, { type: 'vote', seat: 1 })).toBe('seat');
		expect(refused(t, 2, { type: 'vote', seat: 0 })).toBe('vote');
		expect(refused(t, 2, { type: 'vote', seat: 3 })).toBe('vote');
		expect(werewordsTableView(vote(t, { 2: 4, 3: 1 }), 0).end).toEqual({
			outcome: 'named',
			seer: 1,
			named: 1
		});
		expect(werewordsTableView(vote(t, { 2: 4, 3: 5 }), 0).end?.outcome).toBe('missed');
	});

	it('has everyone point at a werewolf once time is up; a tie shows everyone tied', () => {
		expect(refused(looked(), 1, { type: 'time' }, 200_000)).toBe('time');
		const t = play(looked(), [[1, { type: 'time' }]], 240_000);
		expect(werewordsTableView(t, 0)).toMatchObject({
			phase: 'werewolf',
			ranOut: 'time',
			voters: 7
		});
		expect(refused(t, 1, { type: 'vote', seat: 1 })).toBe('vote');
		const tied = vote(t, { 0: 2, 1: 2, 2: 4, 3: 4, 4: 2, 5: 4, 6: 5 });
		expect(werewordsTableView(tied, 0).end).toMatchObject({ outcome: 'caught', named: 2 });
		const wrong = vote(t, { 0: 4, 1: 4, 2: 4, 3: 4, 4: 2, 5: 4, 6: 4 });
		expect(werewordsTableView(wrong, 0).end).toMatchObject({ outcome: 'escaped', named: 4 });
	});

	it('lets the host go on without someone, and deal the next round to a new Mayor', () => {
		let t = play(table(), [['host', { type: 'skip' }]]);
		expect(werewordsTableView(t, 0).phase).toBe('ask');
		expect(refused(t, 'host', { type: 'skip' })).toBe('phase');
		t = play(t, [
			['host', { type: 'clock', run: false }],
			[0, { type: 'correct' }],
			['host', { type: 'skip' }]
		]);
		expect(werewordsTableView(t, 0).end).toEqual({ outcome: 'missed', seer: 1 });
		t = play(t, [['host', { type: 'next' }]]);
		expect(werewordsTableView(t, 0)).toMatchObject({ phase: 'deal', mayor: 1, seen: [], cast: 0 });
	});

	it('reads actions and setups off a device, and drops anything else', () => {
		expect(parseWerewordsAction({ type: 'answer', answer: 'maybe' })).toEqual({
			type: 'answer',
			answer: 'maybe'
		});
		expect(parseWerewordsAction({ type: 'answer', answer: 'correct' })).toBeNull();
		expect(parseWerewordsAction({ type: 'vote' })).toBeNull();
		expect(parseWerewordsAction(null)).toBeNull();
		expect(parseWerewordsSetup(SETUP, 7)).toEqual(SETUP);
		expect(parseWerewordsSetup(SETUP, 11)).toBeNull();
		expect(parseWerewordsSetup({ ...SETUP, list: 'nope' }, 7)).toBeNull();
	});
});
