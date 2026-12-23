/**
 * The secret word games of places on each player's own device: every move checked, the clock kept
 * by the room, and each device sent only its own card. The rules themselves are in each game's
 * own tests file (`data/ruleset/spyfall.tests.json`).
 */
import { placeRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	parsePlaceAction,
	parsePlaceSetup,
	placeAct,
	placeParty,
	placeSeatView,
	placeTableView,
	placeWaitingOn,
	type PlaceAction,
	type PlaceTable
} from './place-party.ts';

const SPYFALL = placeRules();
const NAMES = ['Alex', 'Bea', 'Cal', 'Dee'];
const PLACE = SPYFALL.places[0].name;
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};
const none = () => 0;

/** The first place, Cal (seat 2) the Stranger, Alex (seat 0) asking first; 8 minutes. */
const table = () =>
	placeParty(SPYFALL).start({ seconds: 480 }, NAMES, sequence(0, 0.5, 0, 0, 0, 0), 0);

function play(start: PlaceTable, moves: [Actor, PlaceAction][], now = 0): PlaceTable {
	return moves.reduce((t, [by, action]) => {
		const next = placeAct(t, by, action, none, now);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = () =>
	play(
		table(),
		NAMES.map((_, seat): [Actor, PlaceAction] => [seat, { type: 'seen' }])
	);
const refused = (t: PlaceTable, by: Actor, action: PlaceAction, now = 0) =>
	placeAct(t, by, action, none, now);

describe('a game of places on own devices', () => {
	it('sends each device only its own card, and the table nothing about the Stranger', () => {
		const t = looked();
		expect(placeSeatView(t, 2).card).toEqual({ odd: true });
		expect(placeSeatView(t, 0).card).toMatchObject({ odd: false, place: PLACE });
		const view = placeTableView(t, 0);
		expect(view.odd).toBeUndefined();
		expect(JSON.stringify(view)).not.toContain(PLACE);
	});

	it('starts the clock once everyone has looked', () => {
		const t = play(table(), [[0, { type: 'seen' }]]);
		expect(placeTableView(t, 0).phase).toBe('deal');
		expect(placeWaitingOn(t)).toEqual([1, 2, 3]);
		expect(placeTableView(looked(), 60_000).clock).toEqual({ left: 420_000, running: true });
	});

	it('lets whoever asks pass the question on, never straight back', () => {
		const t = play(looked(), [[0, { type: 'answered', seat: 1 }]]);
		expect(placeTableView(t, 0)).toMatchObject({ asking: 1, mayAsk: [2, 3] });
		expect(refused(t, 0, { type: 'answered', seat: 2 })).toBe('turn');
		expect(refused(t, 1, { type: 'answered', seat: 0 })).toBe('seat');
	});

	it('ends the round when most of the table but the accused say yes', () => {
		let t = play(looked(), [[0, { type: 'accuse', seat: 2 }]], 1000);
		expect(placeTableView(t, 9000).clock).toEqual({ left: 479_000, running: false });
		expect(placeTableView(t, 0).accusing).toEqual({ by: 0, seat: 2, cast: 1, voters: 3 });
		expect(placeWaitingOn(t)).toEqual([1, 3]);
		expect(refused(t, 2, { type: 'vote', seat: 2, yes: false })).toBe('seat');
		t = play(t, [
			[1, { type: 'vote', seat: 2, yes: true }],
			[3, { type: 'vote', seat: 2, yes: false }]
		]);
		expect(placeTableView(t, 0)).toMatchObject({
			phase: 'done',
			odd: 2,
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
		const view = placeTableView(t, 2000);
		expect(view).toMatchObject({ phase: 'ask', mayAccuse: [1, 2, 3], clock: { running: true } });
		expect(view.accusing).toBeUndefined();
		expect(refused(t, 0, { type: 'accuse', seat: 3 })).toBe('used');
	});

	it('lets only the Stranger stop the clock to name the place', () => {
		expect(refused(looked(), 0, { type: 'know' })).toBe('seat');
		const t = play(looked(), [[2, { type: 'know' }]]);
		expect(placeTableView(t, 0)).toMatchObject({ phase: 'guess', odd: 2 });
		expect(refused(t, 2, { type: 'guess', place: 'Nowhere' })).toBe('place');
		const right = play(t, [[2, { type: 'guess', place: PLACE }]]);
		expect(placeTableView(right, 0).end).toMatchObject({ outcome: 'named', guess: PLACE });
	});

	it('takes the turns to accuse once the clock is out, and the Stranger gets away', () => {
		const t = looked();
		expect(refused(t, 0, { type: 'time' }, 400_000)).toBe('time');
		let late = play(t, [[3, { type: 'time' }]], 479_500);
		expect(placeTableView(late, 0)).toMatchObject({ phase: 'final', finalTurn: 0 });
		expect(refused(late, 1, { type: 'accuse', seat: 2 })).toBe('turn');
		late = play(late, [
			[0, { type: 'accuse', seat: 1 }],
			[2, { type: 'vote', seat: 1, yes: false }],
			[3, { type: 'vote', seat: 1, yes: false }],
			[1, { type: 'pass' }],
			[2, { type: 'pass' }],
			[3, { type: 'pass' }]
		]);
		expect(placeTableView(late, 0).end?.outcome).toBe('escaped');
	});

	it('lets the host pause, go on without someone, and deal the next round', () => {
		let t = play(looked(), [['host', { type: 'clock', run: false }]], 5000);
		expect(placeTableView(t, 9000).clock).toEqual({ left: 475_000, running: false });
		expect(refused(t, 0, { type: 'clock', run: true })).toBe('host');
		t = play(t, [['host', { type: 'skip' }]]);
		expect(placeTableView(t, 0).asking).toBe(1);
		t = play(t, [
			[2, { type: 'know' }],
			['host', { type: 'skip' }]
		]);
		expect(placeTableView(t, 0).end).toMatchObject({ outcome: 'missed' });
		expect(placeTableView(t, 0).end?.guess).toBeUndefined();
		t = play(t, [['host', { type: 'next' }]]);
		expect(placeTableView(t, 0)).toMatchObject({ phase: 'deal', seen: [] });
	});

	it('reads actions and setups off a device, and drops anything else', () => {
		expect(parsePlaceAction({ type: 'accuse', seat: 1 })).toEqual({ type: 'accuse', seat: 1 });
		expect(parsePlaceAction({ type: 'accuse' })).toBeNull();
		expect(parsePlaceAction({ type: 'vote', seat: 1 })).toBeNull();
		expect(parsePlaceAction({ type: 'clock', run: 1 })).toBeNull();
		expect(parsePlaceAction({ type: 'cheat' })).toBeNull();
		expect(parsePlaceSetup(SPYFALL, { seconds: 480 }, 4)).toEqual({ seconds: 480 });
		expect(parsePlaceSetup(SPYFALL, { seconds: 480 }, 13)).toBeNull();
		expect(parsePlaceSetup(SPYFALL, { seconds: -1 }, 4)).toBeNull();
	});
});
