/**
 * Undercover on each player's own device: every move checked, and each device sent only its own
 * card. The rules are https://yanstarstudio.com/undercover-how-to-play's, tested in
 * undercover.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import { OWN_WORDS } from './table.ts';
import {
	parseUndercoverAction,
	parseUndercoverSetup,
	UNDERCOVER_PARTY,
	undercoverAct,
	undercoverSeatView,
	undercoverTableView,
	undercoverWaitingOn,
	type UndercoverAction,
	type UndercoverTable
} from './undercover-party.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay'];
const none = () => 0;
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

/** Dog for the Civilians; Cal (seat 2) is the Undercover with Wolf, Fay (seat 5) Mr. White. */
const table = () =>
	UNDERCOVER_PARTY.start(
		{ list: OWN_WORDS, ownWords: ['Dog', 'Wolf'], undercovers: 1, mrWhite: true },
		NAMES,
		sequence(0, 0, 0.4, 0.99, 0),
		0
	);

function play(start: UndercoverTable, moves: [Actor, UndercoverAction][]): UndercoverTable {
	return moves.reduce((t, [by, action]) => {
		const next = undercoverAct(t, by, action, none);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = (t: UndercoverTable) =>
	play(
		t,
		NAMES.map((_, seat): [Actor, UndercoverAction] => [seat, { type: 'seen' }])
	);
function clued(t: UndercoverTable): UndercoverTable {
	let out = t.game.round.phase === 'deal' ? looked(t) : t;
	for (;;) {
		const { turn } = undercoverTableView(out);
		if (turn === undefined) return out;
		out = play(out, [[turn, { type: 'said' }]]);
	}
}
/** Everyone still in votes for `seat`, who votes for `other`. */
const putOut = (t: UndercoverTable, seat: number, other: number) =>
	play(
		t,
		undercoverTableView(t).left.map((by): [Actor, UndercoverAction] => [
			by,
			{ type: 'vote', seat: by === seat ? other : seat }
		])
	);

describe('what each device is sent', () => {
	it('a card has its own word only, never which word it is, and the table neither', () => {
		const t = table();
		expect(undercoverSeatView(t, 0).card).toEqual({ word: 'Dog' });
		expect(undercoverSeatView(t, 2).card).toEqual({ word: 'Wolf' });
		expect(undercoverSeatView(t, 5).card).toEqual({});
		for (const at of [t, looked(t), clued(t)]) {
			const sent = JSON.stringify(undercoverTableView(at));
			expect(sent).not.toMatch(/Dog|Wolf|civilian|mr-white|"undercover"/);
		}
	});

	it('a player voted out shows their role, and the words only once a side has won', () => {
		const t = putOut(clued(table()), 0, 1);
		expect(undercoverTableView(t)).toMatchObject({
			phase: 'out',
			out: { seat: 0, role: 'civilian' }
		});
		expect(JSON.stringify(undercoverTableView(t))).not.toMatch(/Dog|Wolf/);
	});
});

describe('the clues and the vote', () => {
	it('go round everyone still in, each passing on their own turn', () => {
		const t = looked(table());
		expect(undercoverTableView(t)).toMatchObject({ turn: 0, left: [0, 1, 2, 3, 4, 5] });
		expect(undercoverAct(t, 1, { type: 'said' }, none)).toBe('turn');
		expect(undercoverTableView(play(t, [[0, { type: 'said' }]]))).toMatchObject({
			turn: 1,
			said: [0]
		});
	});

	it('those out neither vote nor are voted for, and the next clue round leaves them out', () => {
		const out = putOut(clued(table()), 0, 1);
		expect(undercoverWaitingOn(out)).toEqual([]);
		expect(undercoverAct(out, 3, { type: 'on', at: 2 }, none)).toBe('phase');
		const next = play(out, [[3, { type: 'on', at: 1 }]]);
		expect(undercoverTableView(next)).toMatchObject({ clueRound: 2, turn: 1, voted: 0 });
		// A second tap on the same button does nothing.
		expect(undercoverAct(next, 4, { type: 'on', at: 1 }, none)).toBe('phase');
		const vote = clued(next);
		expect(undercoverWaitingOn(vote)).toEqual([1, 2, 3, 4, 5]);
		expect(undercoverAct(vote, 0, { type: 'vote', seat: 2 }, none)).toBe('seat');
		expect(undercoverAct(vote, 1, { type: 'vote', seat: 0 }, none)).toBe('vote');
		expect(undercoverAct(vote, 1, { type: 'vote', seat: 1 }, none)).toBe('vote');
	});

	it('a tie puts no one out', () => {
		const t = play(clued(table()), [
			[0, { type: 'vote', seat: 1 }],
			[1, { type: 'vote', seat: 0 }],
			['host', { type: 'skip' }]
		]);
		expect(undercoverTableView(t)).toMatchObject({ phase: 'out', out: null });
	});
});

describe('Mr. White voted out', () => {
	const caught = () => putOut(clued(table()), 5, 0);

	it('wins alone with the Civilians’ word, whatever its capitals', () => {
		const t = caught();
		expect(undercoverWaitingOn(t)).toEqual([5]);
		expect(undercoverAct(t, 0, { type: 'guess', word: 'Dog' }, none)).toBe('seat');
		const right = play(t, [[5, { type: 'guess', word: ' dog' }]]);
		expect(undercoverTableView(right).end).toMatchObject({
			winner: 'mr-white',
			civilian: 'Dog',
			undercover: 'Wolf'
		});
	});

	it('a wrong guess is shown, but not the word, as the others play on', () => {
		const wrong = play(caught(), [[5, { type: 'guess', word: 'Cat' }]]);
		const view = undercoverTableView(wrong);
		expect(view).toMatchObject({ phase: 'out', guess: 'Cat' });
		expect(JSON.stringify(view)).not.toMatch(/Dog|Wolf/);
		// The guess goes with the clue round it ended.
		expect(undercoverTableView(play(wrong, [[0, { type: 'on', at: 1 }]])).guess).toBeUndefined();
	});
});

describe('the host', () => {
	it('starts the next round once a side has won, which a player may not', () => {
		const first = play(putOut(clued(table()), 5, 0), [[5, { type: 'guess', word: 'Dog' }]]);
		expect(undercoverAct(first, 0, { type: 'next' }, none)).toBe('host');
		const next = play(first, [['host', { type: 'next' }]]);
		expect(undercoverTableView(next)).toMatchObject({ phase: 'deal', seen: [], clueRound: 1 });
		expect(undercoverTableView(next).left).toHaveLength(6);
	});

	it('goes on without someone who left, whatever the table waits for', () => {
		const skip: [Actor, UndercoverAction] = ['host', { type: 'skip' }];
		expect(undercoverAct(table(), 0, { type: 'skip' }, none)).toBe('host');
		const clues = play(table(), [skip]);
		expect(undercoverTableView(clues).phase).toBe('clues');
		expect(undercoverTableView(play(clues, [skip])).turn).toBe(1);
		expect(undercoverTableView(play(putOut(clued(table()), 5, 0), [skip])).phase).toBe('out');
	});
});

describe('what a device sends', () => {
	it('reads only moves the game has', () => {
		expect(parseUndercoverAction({ type: 'on', at: 1, extra: 1 })).toEqual({ type: 'on', at: 1 });
		for (const bad of [null, { type: 'win' }, { type: 'vote' }, { type: 'on' }, { type: 'guess' }])
			expect(parseUndercoverAction(bad)).toBeNull();
	});

	it('a setup is checked for the players who joined', () => {
		const setup = { list: 'animals', undercovers: 1, mrWhite: false };
		expect(parseUndercoverSetup(setup, 4)).toEqual(setup);
		expect(parseUndercoverSetup({ ...setup, undercovers: 2 }, 4)).toBeNull();
		expect(parseUndercoverSetup({ ...setup, undercovers: 'two' }, 4)).toBeNull();
		expect(parseUndercoverSetup({ ...setup, list: 4 }, 4)).toBeNull();
	});
});
