/**
 * The secret word games of questions on each player's own device: the clock kept by the room, the
 * word sent only to those who know it, and what the host may do. The rules themselves are in each
 * game's own tests file (`testing/games/leading-question.tests.json`, `moonword.tests.json`).
 */
import { askRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	askAct,
	askParty,
	askSeatView,
	askTableView,
	askWaitingOn,
	parseAskAction,
	parseAskSetup,
	type AskAction,
	type AskTable
} from './ask-party.ts';
import { OWN_WORDS } from './table.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus'];
const SETUP = { list: OWN_WORDS, ownWords: ['Piano'], seconds: 240 };
const none = () => 0;

/** `id` with these roles dealt and Alex (seat 0) the one who answers. */
function table(id: Parameters<typeof askRules>[0], roles: (string | null)[]): AskTable {
	const start = askParty(askRules(id)).start(SETUP, NAMES.slice(0, roles.length), none, 0);
	const { game } = start;
	return { ...start, game: { ...game, round: { ...game.round, roles, answerer: 0 } } };
}
/** Cal (seat 2) the Tipster. */
const leading = () => table('leading-question', [null, 'regular', 'tipster', 'regular', 'regular']);
/** Bea (seat 1) the Seer, Cal and Dee (2 and 3) the Werewolves. */
const moonword = () =>
	table('moonword', [
		'villager',
		'seer',
		'werewolf',
		'werewolf',
		'villager',
		'villager',
		'villager'
	]);

function play(start: AskTable, moves: [Actor, AskAction][], now = 0): AskTable {
	return moves.reduce((t, [by, action]) => {
		const next = askAct(t, by, action, none, now);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = (t: AskTable) =>
	play(
		t,
		t.game.players.map((_, seat): [Actor, AskAction] => [seat, { type: 'seen' }])
	);
const refused = (t: AskTable, by: Actor, action: AskAction, now = 0) =>
	askAct(t, by, action, none, now);

describe('a secret word game of questions on own devices', () => {
	it('never sends the word or a role to the table while they are secret', () => {
		const t = looked(leading());
		expect(askSeatView(t, 0).card).toEqual({ answers: true, word: 'Piano' });
		expect(askSeatView(t, 2).card).toEqual({ role: 'tipster', word: 'Piano' });
		expect(askSeatView(t, 1).card).toEqual({ role: 'regular' });
		expect(JSON.stringify(askTableView(t, 0))).not.toMatch(/Piano|tipster/);
		expect(JSON.stringify(askTableView(looked(moonword()), 0))).not.toMatch(/Piano|seer|werewolf/);
		// Time up, the table is told whom to look for but not the word, or who.
		const up = play(looked(moonword()), [[1, { type: 'time' }]], 240_000);
		expect(askTableView(up, 0)).toMatchObject({ phase: 'name', search: { seek: 'werewolf' } });
		expect(JSON.stringify(askTableView(up, 0))).not.toMatch(/Piano|roles/);
	});

	it('runs the clock once everyone has looked, and takes a device’s word only when it is out', () => {
		expect(askWaitingOn(leading())).toEqual([0, 1, 2, 3, 4]);
		const t = looked(leading());
		expect(askTableView(t, 100_000).clock).toEqual({ left: 140_000, running: true });
		expect(refused(t, 1, { type: 'time' }, 200_000)).toBe('time');
		const lost = play(t, [[1, { type: 'time' }]], 240_000);
		expect(askTableView(lost, 0)).toMatchObject({ word: 'Piano', end: { outcome: 'lost' } });
	});

	it('waits on everyone but the finder, then on whoever has not pointed', () => {
		let t = play(looked(leading()), [[0, { type: 'found', seat: 1 }]], 60_000);
		expect(askTableView(t, 90_000).clock).toEqual({ left: 180_000, running: false });
		expect(askWaitingOn(t)).toEqual([0, 2, 3, 4]);
		t = play(
			t,
			[0, 2, 3, 4].map((seat): [Actor, AskAction] => [seat, { type: 'judge', yes: false }])
		);
		t = play(t, [[0, { type: 'vote', seat: 2 }]]);
		expect(askWaitingOn(t)).toEqual([1, 2, 3, 4]);
		expect(askTableView(t, 0)).toMatchObject({ cast: 1, voters: 5 });
		expect(askSeatView(t, 0).vote).toBe(2);
	});

	it('shows the role that names someone, on its own clock', () => {
		const t = play(looked(moonword()), [[0, { type: 'found' }]]);
		expect(askTableView(t, 5000)).toMatchObject({
			namers: [2, 3],
			talk: { left: 10_000, running: true },
			search: { seek: 'seer', by: 'werewolf' },
			voters: 2
		});
		expect(askWaitingOn(t)).toEqual([2, 3]);
	});

	it('lets the host go on without someone, and deal the next round', () => {
		let t = play(leading(), [['host', { type: 'skip' }]]);
		expect(askTableView(t, 0).phase).toBe('ask');
		expect(refused(t, 'host', { type: 'skip' })).toBe('phase');
		expect(refused(t, 1, { type: 'skip' })).toBe('host');
		t = play(t, [
			['host', { type: 'clock', run: false }],
			[0, { type: 'found', seat: 1 }],
			['host', { type: 'skip' }],
			['host', { type: 'skip' }]
		]);
		expect(askTableView(t, 0)).toMatchObject({ phase: 'name', tied: true });
		t = play(t, [
			['host', { type: 'skip' }],
			['host', { type: 'next' }]
		]);
		expect(askTableView(t, 0)).toMatchObject({ phase: 'deal', answerer: 1, seen: [], cast: 0 });
		// No Werewolf named anyone, so they miss the Seer.
		const none = play(looked(moonword()), [
			[0, { type: 'found' }],
			['host', { type: 'skip' }]
		]);
		expect(askTableView(none, 0).end).toMatchObject({ outcome: 'missed', winner: 'village' });
		expect(askTableView(none, 0).end?.named).toBeUndefined();
	});

	it('reads actions and setups off a device, and drops anything else', () => {
		const same: AskAction[] = [
			{ type: 'judge', yes: true },
			{ type: 'found' },
			{ type: 'found', seat: 1 },
			{ type: 'answer', answer: 'maybe' }
		];
		for (const action of same) expect(parseAskAction(action)).toEqual(action);
		for (const raw of [
			{ type: 'judge' },
			{ type: 'found', seat: '1' },
			{ type: 'answer', answer: 'correct' },
			{ type: 'vote' },
			{ type: 'cheat' },
			null
		])
			expect(parseAskAction(raw)).toBeNull();
		const rules = askRules('moonword');
		expect(parseAskSetup(rules, SETUP, 7)).toEqual(SETUP);
		expect(parseAskSetup(rules, SETUP, 11)).toBeNull();
		expect(parseAskSetup(rules, { ...SETUP, list: 'nope' }, 7)).toBeNull();
		expect(parseAskSetup(rules, { ...SETUP, seconds: 0 }, 7)).toBeNull();
	});
});
