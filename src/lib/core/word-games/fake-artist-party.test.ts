/**
 * A Fake Artist Goes to New York on each player's own device: every move checked, and each
 * device sent only its own card. The rules are the rulebook's
 * (https://rulespal.com/a-fake-artist-goes-to-new-york/rulebook), tested in fake-artist.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	FAKE_ARTIST_PARTY,
	fakeArtistAct,
	fakeArtistSeatView,
	fakeArtistTableView,
	fakeArtistWaitingOn,
	parseFakeArtistAction,
	parseFakeArtistSetup,
	type FakeArtistAction,
	type FakeArtistTable
} from './fake-artist-party.ts';
import { MASTER, tidyLine } from './fake-artist.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const LINE = [0.1, 0.1, 0.5, 0.4, 0.4, 0.5];
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};
const none = () => 0;

/** Animals: Fake Artist Cal (seat 2), Bea (seat 1) draws first. */
const table = (laps = 1) =>
	FAKE_ARTIST_PARTY.start({ laps, list: 'animals' }, NAMES, sequence(0.5, 0.25, 0), 0);
/** Question Master Alex (seat 0), Fake Artist Dee (seat 3), who draws first. */
const masterTable = () =>
	FAKE_ARTIST_PARTY.start({ laps: 1, list: MASTER }, NAMES, sequence(0, 0.5), 0);

function play(start: FakeArtistTable, moves: [Actor, FakeArtistAction][]): FakeArtistTable {
	return moves.reduce((t, [by, action]) => {
		const next = fakeArtistAct(t, by, action, none);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = (t: FakeArtistTable) =>
	play(
		t,
		fakeArtistTableView(t).artists.map((s): [Actor, FakeArtistAction] => [s, { type: 'seen' }])
	);
function drawn(t: FakeArtistTable): FakeArtistTable {
	let out = looked(t);
	for (let turn = fakeArtistTableView(out).turn; turn; turn = fakeArtistTableView(out).turn)
		out = play(out, [[turn.seat, { type: 'line', points: LINE }]]);
	return out;
}
const votes = (t: FakeArtistTable, ...cast: [number, number][]) =>
	play(
		t,
		cast.map(([by, seat]): [Actor, FakeArtistAction] => [by, { type: 'vote', seat }])
	);
const caught = (t: FakeArtistTable) => votes(drawn(t), [0, 2], [1, 2], [2, 0], [3, 2], [4, 2]);

describe('what each device is sent', () => {
	it('a card is its own seat’s only, and the table never says who the Fake Artist is or the word', () => {
		const t = table();
		const { word } = t.game.round;
		expect(fakeArtistSeatView(t, 0).card).toEqual({ fake: false, category: 'Animals', word });
		expect(fakeArtistSeatView(t, 2).card).toEqual({ fake: true, category: 'Animals' });
		for (const at of [t, looked(t), drawn(t)]) {
			const view = fakeArtistTableView(at);
			expect(view.fake).toBeUndefined();
			expect(view.word).toBeUndefined();
			expect(JSON.stringify(view)).not.toContain(word);
			expect(JSON.stringify(fakeArtistSeatView(at, 2))).not.toContain(word);
		}
	});

	it('votes stay hidden while they come in, but for how many', () => {
		const t = votes(drawn(table()), [0, 2], [1, 2]);
		expect(fakeArtistTableView(t).voted).toBe(2);
		expect(fakeArtistSeatView(t, 0).vote).toBe(2);
		expect(fakeArtistSeatView(t, 3).vote).toBeUndefined();
	});

	it('a caught Fake Artist is named, the word only once they have guessed', () => {
		const t = caught(table());
		expect(fakeArtistTableView(t).fake).toBe(2);
		expect(fakeArtistTableView(t).word).toBeUndefined();
		const guessed = play(t, [[2, { type: 'guess', word: 'Teapot' }]]);
		expect(fakeArtistTableView(guessed).word).toBe(t.game.round.word);
	});
});

describe('the drawing', () => {
	it('starts once every artist has seen their card, and goes round in turn', () => {
		const t = looked(table());
		expect(fakeArtistTableView(t).turn).toEqual({ seat: 1, lap: 1 });
		expect(fakeArtistTableView(t).artists).toEqual([1, 2, 3, 4, 0]);
		expect(fakeArtistAct(t, 0, { type: 'line', points: LINE }, none)).toBe('turn');
		expect(fakeArtistAct(t, 1, { type: 'line', points: [] }, none)).toBe('line');
		expect(fakeArtistWaitingOn(t)).toEqual([1]);
	});

	it('the others see the line grow, and drawing it again clears it', () => {
		const t = play(looked(table()), [[1, { type: 'drawing', points: LINE }]]);
		expect(fakeArtistTableView(t).line).toEqual(LINE);
		expect(fakeArtistAct(t, 2, { type: 'drawing', points: LINE }, none)).toBe('turn');
		const again = play(t, [[1, { type: 'drawing', points: [] }]]);
		expect(fakeArtistTableView(again).line).toEqual([]);
		const done = play(t, [[1, { type: 'line', points: LINE }]]);
		expect(fakeArtistTableView(done)).toMatchObject({
			line: [],
			strokes: [{ seat: 1, points: LINE }],
			turn: { seat: 2, lap: 1 }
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

describe('the pointing', () => {
	it('counts once every artist has pointed; the most fingers catch the Fake Artist', () => {
		const t = votes(drawn(table()), [0, 2], [1, 2], [2, 0], [3, 2]);
		expect(t.game.round.phase).toBe('vote');
		expect(fakeArtistWaitingOn(t)).toEqual([4]);
		expect(votes(t, [4, 1]).game.round).toMatchObject({ phase: 'guess', accused: 2 });
	});

	it('a tie lets the Fake Artist go', () => {
		const t = votes(drawn(table()), [0, 2], [1, 2], [2, 0], [3, 0], [4, 1]);
		expect(t.game.round).toMatchObject({ accused: null, outcome: 'escaped' });
		expect(fakeArtistTableView(t).end?.added).toEqual([0, 0, 2, 0, 0]);
	});

	it('no one points at themselves, nor at the Question Master, who does not point', () => {
		const t = drawn(play(masterTable(), [[0, { type: 'word', category: 'Food', word: 'Pie' }]]));
		expect(fakeArtistAct(t, 1, { type: 'vote', seat: 1 }, none)).toBe('vote');
		expect(fakeArtistAct(t, 1, { type: 'vote', seat: 0 }, none)).toBe('vote');
		expect(fakeArtistAct(t, 0, { type: 'vote', seat: 1 }, none)).toBe('seat');
	});
});

describe('the caught Fake Artist’s guess', () => {
	it('the word itself wins the round at once, whatever its capitals', () => {
		const t = caught(table());
		const word = ` ${t.game.round.word.toUpperCase()}!`;
		expect(fakeArtistAct(t, 0, { type: 'guess', word }, none)).toBe('seat');
		expect(play(t, [[2, { type: 'guess', word }]]).game.round.outcome).toBe('guessed');
	});

	it('any other guess is marked by an artist, never the Fake Artist', () => {
		const t = play(caught(table()), [[2, { type: 'guess', word: 'Teapot' }]]);
		expect(fakeArtistAct(t, 2, { type: 'mark', right: true }, none)).toBe('seat');
		expect(fakeArtistSeatView(t, 2).marks).toBe(false);
		expect(fakeArtistSeatView(t, 0).marks).toBe(true);
		const wrong = play(t, [[0, { type: 'mark', right: false }]]);
		expect(fakeArtistTableView(wrong).end).toMatchObject({
			outcome: 'caught',
			added: [1, 1, 0, 1, 1]
		});
	});

	it('with a Question Master, only they mark it', () => {
		const t = play(
			votes(
				drawn(play(masterTable(), [[0, { type: 'word', category: '', word: 'Pie' }]])),
				[1, 3],
				[2, 3],
				[3, 1],
				[4, 3]
			),
			[[3, { type: 'guess', word: 'Cake' }]]
		);
		expect(fakeArtistWaitingOn(t)).toEqual([0]);
		expect(fakeArtistAct(t, 1, { type: 'mark', right: true }, none)).toBe('seat');
		expect(play(t, [[0, { type: 'mark', right: true }]]).game.round.outcome).toBe('guessed');
	});
});

describe('the host', () => {
	it('starts the next round, which a player may not', () => {
		const t = votes(drawn(table()), [0, 2], [1, 2], [2, 0], [3, 0], [4, 1]);
		expect(fakeArtistAct(t, 0, { type: 'next' }, none)).toBe('host');
		const next = play(t, [['host', { type: 'next' }]]);
		expect(next.game.round.phase).toBe('deal');
		expect(next.votes).toEqual([null, null, null, null, null]);
		expect(next.game.points).toEqual([0, 0, 2, 0, 0]);
	});

	it('goes on without someone who left, whatever the table waits for', () => {
		expect(fakeArtistAct(table(), 0, { type: 'skip' }, none)).toBe('host');
		const skip: [Actor, FakeArtistAction] = ['host', { type: 'skip' }];
		// The Question Master who never writes passes the round on.
		expect(play(masterTable(), [skip]).game.round.master).toBe(1);
		const drawing = play(table(), [skip]);
		expect(drawing.game.round.phase).toBe('draw');
		// Their line is left out, and the next artist draws.
		const passed = play(drawing, [skip]);
		expect(passed.game.round.strokes).toEqual([{ seat: 1, points: [] }]);
		expect(fakeArtistTableView(passed).turn?.seat).toBe(2);
		const counted = play(votes(drawn(table()), [0, 2], [1, 2]), [skip]);
		expect(counted.game.round.phase).toBe('guess');
		expect(play(counted, [skip]).game.round.outcome).toBe('caught');
	});
});

describe('what a device sends', () => {
	it('is checked for shape', () => {
		expect(parseFakeArtistAction({ type: 'line', points: [1, 2] })).toBeNull();
		expect(parseFakeArtistAction({ type: 'line', points: [1, 2, 'x'] })).toBeNull();
		expect(parseFakeArtistAction({ type: 'word', category: 'Food', word: ' ' })).toBeNull();
		expect(parseFakeArtistAction({ type: 'word', word: ' Pie ' })).toEqual({
			type: 'word',
			category: '',
			word: 'Pie'
		});
		expect(parseFakeArtistAction({ type: 'guess', word: 'x'.repeat(41) })).toBeNull();
		expect(parseFakeArtistAction({ type: 'reveal' })).toBeNull();
	});

	it('a setup needs its laps, a list, and four players for a Question Master', () => {
		expect(parseFakeArtistSetup({ laps: 2, list: 'animals' }, 3)).toEqual({
			laps: 2,
			list: 'animals'
		});
		expect(parseFakeArtistSetup({ laps: 9, list: 'animals' }, 3)).toBeNull();
		expect(parseFakeArtistSetup({ laps: 2, list: 'nothing' }, 3)).toBeNull();
		expect(parseFakeArtistSetup({ laps: 2, list: MASTER }, 3)).toBeNull();
		expect(parseFakeArtistSetup({ laps: 2, list: MASTER }, 4)).not.toBeNull();
	});
});
