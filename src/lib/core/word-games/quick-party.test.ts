/**
 * A quick guessing game on each player's own device (Trevor, 2026-12-22: "the player didn't see the word but
 * other ppl did"): who may make each move, and that the guesser is never sent the word.
 */
import { quickRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { listed } from '#lib/core/testing/word-games/lists.ts';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	quickParty,
	quickAct,
	quickTableView,
	parseQuickAction,
	parseQuickSetup,
	type QuickAction
} from './quick-party.ts';
import type { QuickGame } from './quick.ts';

const QUICK = quickRules();
const PARTY = quickParty(QUICK);

const none = () => 0;
const table = () =>
	PARTY.start({ seconds: 60, ...listed('movies') }, ['Alex', 'Bea', 'Cal'], none, 0);
const act = (game: QuickGame, by: Actor, action: QuickAction, now = 1000) =>
	quickAct(game, by, action, none, now);
function play(start: QuickGame, moves: [Actor, QuickAction][], now = 1000): QuickGame {
	return moves.reduce((game, [by, action]) => {
		const next = act(game, by, action, now);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const running = () => play(table(), [[0, { type: 'start' }]], 0);
const sees = (game: QuickGame, seat: number) => PARTY.seatView(game, seat, 1000);

describe('a quick guessing game on each player’s own device', () => {
	it('sends the word to everyone but the guesser, and never to the table', () => {
		const game = running();
		const word = game.turn.word!;
		expect(sees(game, 1)).toEqual({ seat: 1, word });
		expect(sees(game, 2)).toEqual({ seat: 2, word });
		expect(sees(game, 0)).toEqual({ seat: 0 });
		expect(JSON.stringify(quickTableView(game, 1000))).not.toContain(word);
		expect(quickTableView(game, 1000)).toMatchObject({
			category: 'Movies',
			clock: { left: 59_000, running: true }
		});
	});

	it('starts only when the guesser is ready, whom the table waits for', () => {
		expect(PARTY.waitingOn(table(), 0)).toEqual([0]);
		expect(act(table(), 1, { type: 'start' })).toBe('seat');
		expect(act(running(), 0, { type: 'start' })).toBe('phase');
		expect(PARTY.waitingOn(running(), 0)).toEqual([]);
	});

	it('lets the guesser pass but not mark a word got', () => {
		expect(act(running(), 0, { type: 'mark', at: 0, got: true })).toBe('seat');
		expect(act(running(), 'host', { type: 'mark', at: 0, got: true })).toBe('seat');
		const game = play(running(), [
			[0, { type: 'mark', at: 0, got: false }],
			[2, { type: 'mark', at: 1, got: true }]
		]);
		expect(quickTableView(game, 1000)).toMatchObject({ got: 1, passed: 1 });
	});

	it('marks a word once when two players tap together', () => {
		const game = play(running(), [[1, { type: 'mark', at: 0, got: true }]]);
		expect(act(game, 2, { type: 'mark', at: 0, got: true })).toBe('word');
	});

	it('ends the turn once the server’s own clock has run out', () => {
		expect(act(running(), 1, { type: 'time' }, 30_000)).toBe('time');
		const over = play(running(), [[1, { type: 'time' }]], 59_500);
		expect(quickTableView(over, 60_000).words).toHaveLength(1);
		expect(sees(over, 1)).toEqual({ seat: 1 });
		const next = play(over, [
			[2, { type: 'remark', at: 0 }],
			[1, { type: 'next', turn: 0 }]
		]);
		expect(next.points).toEqual([1, 0, 0]);
		// A second tap on Next does not skip Bea.
		expect(act(next, 2, { type: 'next', turn: 0 })).toBe('phase');
	});

	it('lets only the host go on without someone, and start another round', () => {
		expect(act(table(), 1, { type: 'skip' })).toBe('host');
		const last = play(table(), [
			['host', { type: 'skip' }],
			['host', { type: 'skip' }]
		]);
		expect(last.turn.seat).toBe(2);
		expect(act(last, 'host', { type: 'round' })).toBe('phase');
		const ended = play(last, [
			[2, { type: 'start' }],
			['host', { type: 'skip' }]
		]);
		expect(ended.turn.phase).toBe('review');
		expect(act(ended, 'host', { type: 'skip' })).toBe('phase');
		const done = play(ended, [[0, { type: 'next', turn: 2 }]]);
		expect(quickTableView(done, 0)).toMatchObject({
			added: [0, 0, 0],
			points: [0, 0, 0],
			leaders: []
		});
		expect(act(done, 0, { type: 'round' })).toBe('host');
		expect(play(done, [['host', { type: 'round' }]]).turn.phase).toBe('ready');
	});

	it('reads only moves and setups of the right shape', () => {
		expect(parseQuickAction({ type: 'mark', at: 0, got: true })).toEqual({
			type: 'mark',
			at: 0,
			got: true
		});
		for (const bad of [
			null,
			{ type: 'mark', at: -1, got: true },
			{ type: 'mark', at: 0 },
			{ type: 'remark' },
			{ type: 'next' },
			{ type: 'cheat' }
		])
			expect(parseQuickAction(bad)).toBeNull();
		for (const type of ['start', 'time', 'skip', 'round'])
			expect(parseQuickAction({ type })).toEqual({ type });
		expect(parseQuickAction({ type: 'remark', at: 1 })).toEqual({ type: 'remark', at: 1 });
		expect(parseQuickAction({ type: 'next', turn: 1 })).toEqual({ type: 'next', turn: 1 });

		expect(parseQuickSetup(QUICK, { seconds: 60, ...listed('movies') }, 2)).toEqual({
			seconds: 60,
			...listed('movies')
		});
		expect(
			parseQuickSetup(QUICK, { seconds: 60, list: 'own', ownWords: ['Moon'] }, 2)
		).toBeTruthy();
		for (const [bad, seats] of [
			[null, 2],
			[{ seconds: 60, ...listed('movies') }, 1],
			[{ seconds: 0, ...listed('movies') }, 2],
			[{ seconds: 99_999, ...listed('movies') }, 2],
			[{ seconds: 60 }, 2],
			[{ seconds: 60, list: 'own', ownWords: [1] }, 2]
		] as const)
			expect(parseQuickSetup(QUICK, bad, seats)).toBeNull();
	});
});
