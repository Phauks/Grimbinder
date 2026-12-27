/**
 * Imposter, Crossed Wires and Sketchy Character on each player's own device: every
 * move checked, and each device sent only its own card. The rules are each game's own
 * (`source` in its file), tested in clues.test.ts.
 */
import { wordRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { listed } from '#lib/core/testing/word-games/lists.ts';
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import { clueParty, type ClueAction, type ClueTable } from './clues-party.ts';
import { MASTER } from './clues.ts';
import { tidyLine } from './strokes.ts';
import { OWN_WORDS } from './table.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay'];
const LINE = [0.1, 0.1, 0.5, 0.4, 0.4, 0.5];
const none = () => 0;
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};
const skip: [Actor, ClueAction] = ['host', { type: 'skip' }];
const next: [Actor, ClueAction] = ['host', { type: 'next' }];

const imposter = clueParty(wordRules('imposter'));
const crossed = clueParty(wordRules('crossed-wires'));
const fakeArtist = clueParty(wordRules('sketchy-character'));

const { act, seatView, tableView, waitingOn, parseAction } = imposter;
const tryAct = (t: ClueTable, by: Actor, action: ClueAction) => act(t, by, action, none, 0);
const plain = { counts: {}, grid: false };

/** Imposter, on animals: Cal (seat 2) is the Imposter, Bea (seat 1) gives the first clue. */
const imposterTable = (rounds = 1) =>
	imposter.start(
		{ ...plain, rounds, ...listed('animals') },
		NAMES.slice(0, 4),
		sequence(0, 0.5, 0.25),
		0
	);
/** The same with a word grid: Alex (seat 0) is the Imposter and starts. */
const gridTable = () =>
	imposter.start(
		{ ...plain, rounds: 1, ...listed('animals'), grid: true },
		NAMES.slice(0, 4),
		none,
		0
	);
/** Dog for the Operators; Cal (seat 2) is the Crossed Wire with Wolf, Fay (seat 5) the Dead Line. */
const crossedTable = () =>
	crossed.start(
		{
			...plain,
			rounds: 1,
			list: OWN_WORDS,
			ownWords: ['Dog', 'Wolf'],
			counts: { 'crossed-wire': 1, 'dead-line': 1 }
		},
		NAMES,
		sequence(0, 0, 0.4, 0.99, 0),
		0
	);
/** A Phony, on animals: Cal (seat 2) is the Phony, Bea (seat 1) draws first. */
const artistTable = () =>
	fakeArtist.start(
		{ ...plain, rounds: 1, ...listed('animals') },
		NAMES.slice(0, 5),
		sequence(0, 0.5, 0.25),
		0
	);
/** Patron Alex (seat 0), Phony Dee (seat 3), Bea (seat 1) draws first. */
const masterTable = () =>
	fakeArtist.start(
		{ ...plain, rounds: 1, list: MASTER },
		NAMES.slice(0, 5),
		sequence(0, 0.5, 0),
		0
	);

function play(start: ClueTable, moves: [Actor, ClueAction][]): ClueTable {
	return moves.reduce((t, [by, action]) => {
		const after = tryAct(t, by, action);
		if (typeof after === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${after}`);
		return after;
	}, start);
}
const looked = (t: ClueTable) =>
	play(
		t,
		waitingOn(t, 0).map((seat): [Actor, ClueAction] => [seat, { type: 'seen' }])
	);
/** Everyone has looked at their card and given their clues, up to the vote. */
function clued(t: ClueTable): ClueTable {
	let out = t.game.round.phase === 'deal' ? looked(t) : t;
	const clue: ClueAction =
		t.game.game === 'sketchy-character' ? { type: 'line', points: LINE } : { type: 'said' };
	for (let { now } = tableView(out, 0); now; now = tableView(out, 0).now)
		out = play(out, [[now.seat, clue]]);
	return out;
}
const votes = (t: ClueTable, ...cast: [number, number][]) =>
	play(
		t,
		cast.map(([by, seat]): [Actor, ClueAction] => [by, { type: 'vote', seat }])
	);
/** Everyone still in votes for `seat`, who votes for `other`. */
const putOut = (t: ClueTable, seat: number, other: number) =>
	votes(t, ...tableView(t, 0).left.map((by): [number, number] => [by, by === seat ? other : seat]));

const caughtImposter = () => putOut(clued(imposterTable()), 2, 0);
const caughtArtist = () => putOut(clued(artistTable()), 2, 0);

describe('what each device is sent', () => {
	it.each([
		{ game: 'Imposter', start: imposterTable, role: 'imposter' },
		{ game: 'A Phony', start: artistTable, role: 'phony' }
	])('$game: a card is its own seat’s, and the table never says who or what', ({ start, role }) => {
		const t = start();
		const { word } = t.game.round;
		expect(seatView(t, 0, 0).card).toEqual({ word, category: 'Animals' });
		expect(seatView(t, 2, 0).card).toEqual({ role, category: 'Animals' });
		for (const at of [t, looked(t), clued(t), votes(clued(t), [0, 2], [1, 2])]) {
			const view = tableView(at, 0);
			expect(view.out).toBeUndefined();
			expect(view.end).toBeUndefined();
			expect(JSON.stringify(view)).not.toContain(word);
			expect(JSON.stringify(view)).not.toContain(`"${role}"`);
			expect(JSON.stringify(seatView(at, 2, 0))).not.toContain(word);
		}
	});

	it('Crossed Wires: a card has its own word only, never which word it is', () => {
		const t = crossedTable();
		expect(seatView(t, 0, 0).card).toEqual({ word: 'Dog' });
		expect(seatView(t, 2, 0).card).toEqual({ word: 'Wolf' });
		expect(seatView(t, 5, 0).card).toEqual({ role: 'dead-line' });
		for (const at of [t, looked(t), clued(t)])
			expect(JSON.stringify(tableView(at, 0))).not.toMatch(
				/Dog|Wolf|operator|dead-line|"crossed-wire"/
			);
	});

	it('Crossed Wires: a player voted out shows their role, the words only once a side has won', () => {
		const t = putOut(clued(crossedTable()), 0, 1);
		expect(tableView(t, 0)).toMatchObject({ phase: 'out', out: { seat: 0, role: 'operator' } });
		expect(JSON.stringify(tableView(t, 0))).not.toMatch(/Dog|Wolf/);
	});

	it('a word grid goes to every device, the word in it not marked', () => {
		const t = gridTable();
		const view = tableView(t, 0);
		expect(view.grid).toHaveLength(16);
		expect(view.grid).toContain(t.game.round.word);
		expect(view.word).toBeUndefined();
		expect(seatView(t, 0, 0).card?.word).toBeUndefined();
	});

	it('votes stay hidden while they come in, but for how many', () => {
		const t = votes(clued(imposterTable()), [0, 2], [1, 2]);
		expect(tableView(t, 0).voted).toBe(2);
		expect(seatView(t, 0, 0).vote).toBe(2);
		expect(seatView(t, 3, 0).vote).toBeUndefined();
	});

	it.each([
		{ game: 'Imposter', caught: caughtImposter, role: 'imposter' },
		{ game: 'A Phony', caught: caughtArtist, role: 'phony' }
	])('$game: whoever is caught is named, the word only once they have guessed', (row) => {
		const t = row.caught();
		expect(tableView(t, 0).out).toEqual({ seat: 2, role: row.role });
		expect(tableView(t, 0).word).toBeUndefined();
		const guessed = play(t, [[2, { type: 'guess', word: 'Teapot' }]]);
		expect(tableView(guessed, 0).word).toBe(t.game.round.word);
	});
});

describe('the clues', () => {
	it('start once everyone has seen their card, and each player passes on their own', () => {
		const one = play(imposterTable(2), [[0, { type: 'seen' }]]);
		expect(tableView(one, 0)).toMatchObject({ phase: 'deal', seen: [0], round: 1 });
		expect(waitingOn(one, 0)).toEqual([1, 2, 3]);

		const t = looked(imposterTable(2));
		expect(tableView(t, 0)).toMatchObject({ now: { seat: 1, last: false }, round: 1, rounds: 2 });
		expect(tryAct(t, 0, { type: 'said' })).toBe('turn');
		expect(tryAct(t, 1, { type: 'line', points: LINE })).toBe('turn');
		const after = play(t, [
			[1, { type: 'said' }],
			[2, { type: 'said' }]
		]);
		expect(tableView(after, 0)).toMatchObject({ said: [1, 2], now: { seat: 3 } });
		expect(waitingOn(after, 0)).toEqual([3]);
	});

	it('are lines on one drawing in A Phony', () => {
		const t = looked(artistTable());
		expect(tableView(t, 0)).toMatchObject({ now: { seat: 1 }, left: [1, 2, 3, 4, 0] });
		expect(tryAct(t, 0, { type: 'line', points: LINE })).toBe('turn');
		expect(tryAct(t, 1, { type: 'line', points: [] })).toBe('line');
		expect(tryAct(t, 1, { type: 'said' })).toBe('turn');
		expect(waitingOn(t, 0)).toEqual([1]);
	});

	it('a line grows on every device, and drawing it again clears it', () => {
		const t = play(looked(artistTable()), [[1, { type: 'drawing', points: LINE }]]);
		expect(tableView(t, 0).line).toEqual(LINE);
		expect(tryAct(t, 2, { type: 'drawing', points: LINE })).toBe('turn');
		expect(tableView(play(t, [[1, { type: 'drawing', points: [] }]]), 0).line).toEqual([]);
		expect(tableView(play(t, [[1, { type: 'line', points: LINE }]]), 0)).toMatchObject({
			line: [],
			strokes: [{ seat: 1, points: LINE }],
			now: { seat: 2 }
		});
	});

	it('a line is thinned to the points that bend it', () => {
		const straight = Array.from({ length: 200 }, (_, i) => [i / 200, i / 200, 0.5]).flat();
		expect(tidyLine(straight)).toEqual([0, 0, 0.5, 0.995, 0.995, 0.5]);
		const corner = [...straight, 0.995, 0.1, 0.5];
		expect(tidyLine(corner)).toEqual([0, 0, 0.5, 0.995, 0.995, 0.5, 0.995, 0.1, 0.5]);
		// A scribble keeps its ends, and stays small enough to send.
		const scribble = Array.from({ length: 1500 }, (_, i) => [i % 2, (i * 7) % 5, 0.5]).flat();
		const thin = tidyLine(scribble);
		expect(thin.length).toBeLessThanOrEqual(1200);
		expect(thin.slice(0, 3)).toEqual(scribble.slice(0, 3));
		expect(thin.slice(-3)).toEqual(scribble.slice(-3));
	});
});

describe('the vote', () => {
	it('counts once everyone has voted, and may change until then', () => {
		const t = votes(clued(imposterTable()), [0, 1], [1, 2], [2, 0], [0, 2]);
		expect(waitingOn(t, 0)).toEqual([3]);
		expect(votes(t, [3, 2]).game.round).toMatchObject({ phase: 'guess', voted: 2 });
	});

	it.each([
		{ game: 'Imposter', start: imposterTable, last: [], added: [0, 0, 2, 0] },
		{ game: 'A Phony', start: artistTable, last: [skip], added: [0, 0, 2, 0, 0] }
	])('$game: a tie, or someone else, lets them get away', ({ start, last, added }) => {
		const tied = play(votes(clued(start()), [0, 2], [1, 2], [2, 0], [3, 0]), last);
		expect(tied.game.round).toMatchObject({ voted: null, outcome: 'escaped' });
		expect(tableView(tied, 0).end?.added).toEqual(added);
		expect(putOut(clued(start()), 0, 1).game.round.outcome).toBe('escaped');
	});

	it('no one votes for themselves, nor before the clues are done', () => {
		expect(tryAct(clued(imposterTable()), 1, { type: 'vote', seat: 1 })).toBe('vote');
		expect(tryAct(looked(imposterTable()), 1, { type: 'vote', seat: 2 })).toBe('phase');
	});

	it('the player who wrote the word neither votes nor is voted for', () => {
		const t = clued(play(masterTable(), [[0, { type: 'word', category: 'Food', word: 'Pie' }]]));
		expect(tryAct(t, 1, { type: 'vote', seat: 0 })).toBe('vote');
		expect(tryAct(t, 0, { type: 'vote', seat: 1 })).toBe('seat');
	});

	it('those out neither vote nor are voted for, and the next clues leave them out', () => {
		const out = putOut(clued(crossedTable()), 0, 1);
		expect(waitingOn(out, 0)).toEqual([]);
		expect(tryAct(out, 3, { type: 'on', at: 2 })).toBe('phase');
		const on = play(out, [[3, { type: 'on', at: 1 }]]);
		expect(tableView(on, 0)).toMatchObject({ turn: 2, now: { seat: 1 }, voted: 0 });
		// A second tap on the same button does nothing.
		expect(tryAct(on, 4, { type: 'on', at: 1 })).toBe('phase');
		const vote = clued(on);
		expect(waitingOn(vote, 0)).toEqual([1, 2, 3, 4, 5]);
		expect(tryAct(vote, 0, { type: 'vote', seat: 2 })).toBe('seat');
		expect(tryAct(vote, 1, { type: 'vote', seat: 0 })).toBe('vote');
	});

	it('a tie puts no one out', () => {
		const t = play(votes(clued(crossedTable()), [0, 1], [1, 0]), [skip]);
		expect(tableView(t, 0)).toMatchObject({ phase: 'out', out: null });
	});
});

describe('the guess of the player voted for', () => {
	it.each([
		{ game: 'Imposter', caught: caughtImposter, seat: 2 },
		{ game: 'A Phony', caught: caughtArtist, seat: 2 },
		{ game: 'Crossed Wires', caught: () => putOut(clued(crossedTable()), 5, 0), seat: 5 }
	])('$game: the word itself wins at once, whatever its capitals', ({ caught, seat }) => {
		const t = caught();
		expect(waitingOn(t, 0)).toEqual([seat]);
		const word = ` ${t.game.round.word.toUpperCase()}!`;
		expect(tryAct(t, 0, { type: 'guess', word })).toBe('seat');
		const right = play(t, [[seat, { type: 'guess', word }]]);
		expect(tableView(right, 0).end?.outcome).toBe('guessed');
	});

	it('any other guess is marked by anyone but whoever made it', () => {
		const t = play(caughtImposter(), [[2, { type: 'guess', word: 'Teapot' }]]);
		expect(tryAct(t, 2, { type: 'mark', right: true })).toBe('seat');
		expect(seatView(t, 2, 0).marks).toBe(false);
		expect(seatView(t, 0, 0).marks).toBe(true);
		expect(waitingOn(t, 0)).toEqual([0, 1, 3]);
		expect(tableView(play(t, [[0, { type: 'mark', right: false }]]), 0).end).toMatchObject({
			outcome: 'caught',
			added: [1, 1, 0, 1]
		});
	});

	it('is marked only by the player who wrote the word, when one did', () => {
		const written = play(masterTable(), [[0, { type: 'word', category: '', word: 'Pie' }]]);
		const t = play(putOut(clued(written), 3, 1), [[3, { type: 'guess', word: 'Cake' }]]);
		expect(waitingOn(t, 0)).toEqual([0]);
		expect(tryAct(t, 1, { type: 'mark', right: true })).toBe('seat');
		expect(play(t, [[0, { type: 'mark', right: true }]]).game.round.outcome).toBe('guessed');
	});

	it('another word of the grid is wrong at once', () => {
		const t = putOut(clued(gridTable()), 0, 1);
		const { grid, word } = t.game.round;
		const wrong = grid!.find((w) => w !== word)!;
		expect(play(t, [[0, { type: 'guess', word: wrong }]]).game.round.outcome).toBe('caught');
		expect(play(t, [[0, { type: 'guess', word }]]).game.round.outcome).toBe('guessed');
	});

	it('wrong as others play on, it is shown, but not the word', () => {
		const wrong = play(putOut(clued(crossedTable()), 5, 0), [[5, { type: 'guess', word: 'Cat' }]]);
		const view = tableView(wrong, 0);
		expect(view).toMatchObject({ phase: 'out', guess: 'Cat' });
		expect(JSON.stringify(view)).not.toMatch(/Dog|Wolf/);
		// The guess goes with the clues it ended.
		expect(tableView(play(wrong, [[0, { type: 'on', at: 1 }]]), 0).guess).toBeUndefined();
	});

	it('right while others play on, its player wins alone, and both words are shown', () => {
		const right = play(putOut(clued(crossedTable()), 5, 0), [[5, { type: 'guess', word: 'dog' }]]);
		expect(tableView(right, 0)).toMatchObject({
			word: 'Dog',
			out: { seat: 5, role: 'dead-line' },
			end: { outcome: 'guessed', near: 'Wolf' }
		});
	});
});

describe('the host', () => {
	it('starts the next round, which a player may not', () => {
		const t = votes(clued(imposterTable()), [0, 2], [1, 2], [2, 0], [3, 0]);
		expect(tryAct(t, 0, { type: 'next' })).toBe('host');
		expect(tableView(play(t, [next]), 0)).toMatchObject({
			phase: 'deal',
			seen: [],
			voted: 0,
			points: [0, 0, 2, 0]
		});
		const won = putOut(clued(crossedTable()), 5, 0);
		const after = play(won, [[5, { type: 'guess', word: 'Dog' }], next]);
		expect(tableView(after, 0)).toMatchObject({ phase: 'deal', turn: 1 });
		expect(tableView(after, 0).left).toHaveLength(6);
	});

	it('goes on without someone who left, whatever the table waits for', () => {
		expect(tryAct(imposterTable(), 0, { type: 'skip' })).toBe('host');
		const clues = play(imposterTable(), [skip]);
		expect(clues.game.round.phase).toBe('clues');
		expect(tableView(play(clues, [skip]), 0).now?.seat).toBe(2);
		// The votes cast count, without whoever hasn't voted.
		const counted = play(votes(clued(imposterTable()), [0, 2], [1, 2]), [skip]);
		expect(counted.game.round.phase).toBe('guess');
		expect(play(counted, [skip]).game.round.outcome).toBe('caught');
		const out = play(putOut(clued(crossedTable()), 5, 0), [skip]);
		expect(tableView(out, 0).phase).toBe('out');
		expect(tableView(play(out, [skip]), 0).turn).toBe(2);
	});

	it('passes on the writing, and leaves out a line not drawn', () => {
		expect(play(masterTable(), [skip]).game.round.master).toBe(1);
		const passed = play(artistTable(), [skip, skip]);
		expect(passed.game.round.strokes).toEqual([{ seat: 1, points: [] }]);
		expect(tableView(passed, 0).now?.seat).toBe(2);
	});
});

describe('what a device sends', () => {
	it('reads only moves the game has', () => {
		expect(parseAction({ type: 'vote', seat: 1, extra: 1 })).toEqual({ type: 'vote', seat: 1 });
		expect(parseAction({ type: 'on', at: 1, extra: 1 })).toEqual({ type: 'on', at: 1 });
		expect(parseAction({ type: 'guess', word: '  Tiger ' })).toEqual({
			type: 'guess',
			word: 'Tiger'
		});
		expect(parseAction({ type: 'word', word: ' Pie ' })).toEqual({
			type: 'word',
			category: '',
			word: 'Pie'
		});
		for (const bad of [
			null,
			'seen',
			{ type: 'win' },
			{ type: 'vote', seat: 'Bea' },
			{ type: 'on' },
			{ type: 'guess', word: ' ' },
			{ type: 'guess', word: 'x'.repeat(41) },
			{ type: 'mark' },
			{ type: 'line', points: [1, 2] },
			{ type: 'line', points: [1, 2, 'x'] },
			{ type: 'word', category: 'Food', word: ' ' }
		])
			expect(parseAction(bad)).toBeNull();
	});

	it('Imposter’s setup is checked for the players who joined', () => {
		const setup = { rounds: 2, ...listed('animals') };
		expect(imposter.parseSetup(setup, 4)).toEqual({ ...setup, counts: {}, grid: false });
		expect(imposter.parseSetup(setup, 2)).toBeNull();
		expect(imposter.parseSetup({ ...setup, rounds: 9 }, 4)).toBeNull();
		expect(imposter.parseSetup({ rounds: 2, list: 'own', ownWords: ['Tea', 1] }, 4)).toBeNull();
		expect(
			imposter.parseSetup({ rounds: 2, list: 'own', ownWords: ['Tea'], grid: true }, 4)
		).toBeNull();
		// Only A Phony has a player write the word.
		expect(imposter.parseSetup({ ...setup, list: MASTER, pack: undefined }, 6)).toBeNull();
	});

	it('Crossed Wires’s setup counts each role', () => {
		const counts = { 'crossed-wire': 1, 'dead-line': 0 };
		const setup = { rounds: 1, ...listed('animals'), counts };
		expect(crossed.parseSetup(setup, 4)).toEqual({ ...setup, grid: false });
		for (const bad of [
			{ 'crossed-wire': 2 },
			{ 'crossed-wire': 'two' },
			{ 'dead-line': undefined }
		])
			expect(crossed.parseSetup({ ...setup, counts: { ...counts, ...bad } }, 4)).toBeNull();
		expect(crossed.parseSetup({ ...setup, list: 4 }, 4)).toBeNull();
	});

	it('Sketchy Character needs a list, and one player more for a Patron', () => {
		const setup = { rounds: 2, ...listed('animals') };
		expect(fakeArtist.parseSetup(setup, 3)).toEqual({ ...setup, counts: {}, grid: false });
		expect(fakeArtist.parseSetup({ ...setup, rounds: 9 }, 3)).toBeNull();
		expect(fakeArtist.parseSetup({ ...setup, list: 'nothing', pack: undefined }, 3)).toBeNull();
		expect(fakeArtist.parseSetup({ ...setup, list: MASTER, pack: undefined }, 3)).toBeNull();
		expect(fakeArtist.parseSetup({ ...setup, list: MASTER }, 4)).not.toBeNull();
	});
});
