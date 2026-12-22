/**
 * Spyfall on each player's own device: every move checked, the clock kept by the room, and each
 * device sent only its own card. The rules are https://gamerules.com/rules/spyfall/'s, tested
 * in spyfall.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import { SPYFALL_PLACES } from './spyfall.ts';
import {
	parseSpyfallAction,
	parseSpyfallSetup,
	SPYFALL_PARTY,
	spyfallAct,
	spyfallSeatView,
	spyfallTableView,
	spyfallWaitingOn,
	type SpyfallAction,
	type SpyfallTable
} from './spyfall-party.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee'];
const PLACE = SPYFALL_PLACES[0].name;
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};
const none = () => 0;

/** The first place, Cal (seat 2) the Spy, Alex (seat 0) asking first; 8 minutes. */
const table = () => SPYFALL_PARTY.start({ seconds: 480 }, NAMES, sequence(0, 0.5, 0, 0, 0, 0), 0);

function play(start: SpyfallTable, moves: [Actor, SpyfallAction][], now = 0): SpyfallTable {
	return moves.reduce((t, [by, action]) => {
		const next = spyfallAct(t, by, action, none, now);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = () =>
	play(
		table(),
		NAMES.map((_, seat): [Actor, SpyfallAction] => [seat, { type: 'seen' }])
	);
const refused = (t: SpyfallTable, by: Actor, action: SpyfallAction, now = 0) =>
	spyfallAct(t, by, action, none, now);

describe('Spyfall on own devices', () => {
	it('sends each device only its own card, and the table nothing about the Spy', () => {
		const t = looked();
		expect(spyfallSeatView(t, 2).card).toEqual({ spy: true });
		expect(spyfallSeatView(t, 0).card).toMatchObject({ spy: false, place: PLACE });
		const view = spyfallTableView(t, 0);
		expect(view.spy).toBeUndefined();
		expect(JSON.stringify(view)).not.toContain(PLACE);
	});

	it('starts the clock once everyone has looked', () => {
		const t = play(table(), [[0, { type: 'seen' }]]);
		expect(spyfallTableView(t, 0).phase).toBe('deal');
		expect(spyfallWaitingOn(t)).toEqual([1, 2, 3]);
		expect(spyfallTableView(looked(), 60_000).clock).toEqual({ left: 420_000, running: true });
	});

	it('lets whoever asks pass the question on, never straight back', () => {
		const t = play(looked(), [[0, { type: 'answered', seat: 1 }]]);
		expect(spyfallTableView(t, 0)).toMatchObject({ asking: 1, mayAsk: [2, 3] });
		expect(refused(t, 0, { type: 'answered', seat: 2 })).toBe('turn');
		expect(refused(t, 1, { type: 'answered', seat: 0 })).toBe('seat');
	});

	it('ends the round when most of the table but the accused say yes', () => {
		let t = play(looked(), [[0, { type: 'accuse', seat: 2 }]], 1000);
		expect(spyfallTableView(t, 9000).clock).toEqual({ left: 479_000, running: false });
		expect(spyfallTableView(t, 0).accusing).toEqual({ by: 0, seat: 2, cast: 1, voters: 3 });
		expect(spyfallWaitingOn(t)).toEqual([1, 3]);
		expect(refused(t, 2, { type: 'vote', seat: 2, yes: false })).toBe('seat');
		t = play(t, [
			[1, { type: 'vote', seat: 2, yes: true }],
			[3, { type: 'vote', seat: 2, yes: false }]
		]);
		expect(spyfallTableView(t, 0)).toMatchObject({
			phase: 'done',
			spy: 2,
			points: [2, 1, 0, 1],
			end: { outcome: 'caught', place: PLACE, accused: 2 }
		});
	});

	it('runs the clock on after an accusation that fails, and each may accuse only once', () => {
		const t = play(
			looked(),
			[
				[0, { type: 'accuse', seat: 1 }],
				[2, { type: 'vote', seat: 1, yes: false }],
				[3, { type: 'vote', seat: 1, yes: false }]
			],
			1000
		);
		const view = spyfallTableView(t, 2000);
		expect(view).toMatchObject({ phase: 'ask', accusers: [0], clock: { running: true } });
		expect(view.accusing).toBeUndefined();
		expect(refused(t, 0, { type: 'accuse', seat: 3 })).toBe('used');
	});

	it('lets only the Spy stop the clock to name the place', () => {
		expect(refused(looked(), 0, { type: 'know' })).toBe('seat');
		const t = play(looked(), [[2, { type: 'know' }]]);
		expect(spyfallTableView(t, 0)).toMatchObject({ phase: 'guess', spy: 2 });
		expect(refused(t, 2, { type: 'guess', place: 'Nowhere' })).toBe('place');
		const right = play(t, [[2, { type: 'guess', place: PLACE }]]);
		expect(spyfallTableView(right, 0).end).toMatchObject({ outcome: 'named', guess: PLACE });
	});

	it('takes the turns to accuse once the clock is out, and the Spy gets away', () => {
		const t = looked();
		expect(refused(t, 0, { type: 'time' }, 400_000)).toBe('time');
		let late = play(t, [[3, { type: 'time' }]], 479_500);
		expect(spyfallTableView(late, 0)).toMatchObject({ phase: 'final', finalTurn: 0 });
		expect(refused(late, 1, { type: 'accuse', seat: 2 })).toBe('turn');
		late = play(late, [
			[0, { type: 'accuse', seat: 1 }],
			[2, { type: 'vote', seat: 1, yes: false }],
			[3, { type: 'vote', seat: 1, yes: false }],
			[1, { type: 'pass' }],
			[2, { type: 'pass' }],
			[3, { type: 'pass' }]
		]);
		expect(spyfallTableView(late, 0).end?.outcome).toBe('escaped');
	});

	it('lets the host pause, go on without someone, and deal the next round', () => {
		let t = play(looked(), [['host', { type: 'clock', run: false }]], 5000);
		expect(spyfallTableView(t, 9000).clock).toEqual({ left: 475_000, running: false });
		expect(refused(t, 0, { type: 'clock', run: true })).toBe('host');
		t = play(t, [['host', { type: 'skip' }]]);
		expect(spyfallTableView(t, 0).asking).toBe(1);
		t = play(t, [
			[2, { type: 'know' }],
			['host', { type: 'skip' }]
		]);
		expect(spyfallTableView(t, 0).end).toMatchObject({ outcome: 'missed' });
		expect(spyfallTableView(t, 0).end?.guess).toBeUndefined();
		t = play(t, [['host', { type: 'next' }]]);
		expect(spyfallTableView(t, 0)).toMatchObject({ phase: 'deal', seen: [] });
	});

	it('reads actions and setups off a device, and drops anything else', () => {
		expect(parseSpyfallAction({ type: 'accuse', seat: 1 })).toEqual({ type: 'accuse', seat: 1 });
		expect(parseSpyfallAction({ type: 'accuse' })).toBeNull();
		expect(parseSpyfallAction({ type: 'vote', seat: 1 })).toBeNull();
		expect(parseSpyfallAction({ type: 'clock', run: 1 })).toBeNull();
		expect(parseSpyfallAction({ type: 'cheat' })).toBeNull();
		expect(parseSpyfallSetup({ seconds: 480 }, 4)).toEqual({ seconds: 480 });
		expect(parseSpyfallSetup({ seconds: 480 }, 13)).toBeNull();
		expect(parseSpyfallSetup({ seconds: -1 }, 4)).toBeNull();
	});
});
