/**
 * Imposter on each player's own device: every move checked, and each device sent only its own
 * card. The rules are the game's common form
 * (https://play.gameonfamily.com/imposter/how-to-play/), tested in imposter.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import {
	IMPOSTER_PARTY,
	imposterAct,
	imposterSeatView,
	imposterTableView,
	imposterWaitingOn,
	parseImposterAction,
	parseImposterSetup,
	type ImposterAction,
	type ImposterTable
} from './imposter-party.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee'];
const none = () => 0;
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

/** Animals: the Imposter is Cal (seat 2), Bea (seat 1) gives the first clue. */
const table = (rounds = 1) =>
	IMPOSTER_PARTY.start({ rounds, list: 'animals' }, NAMES, sequence(0, 0.5, 0.25), 0);
/** The same with a word grid: Alex (seat 0) is the Imposter and starts. */
const gridTable = () =>
	IMPOSTER_PARTY.start({ rounds: 1, list: 'animals', grid: true }, NAMES, none, 0);

function play(start: ImposterTable, moves: [Actor, ImposterAction][]): ImposterTable {
	return moves.reduce((t, [by, action]) => {
		const next = imposterAct(t, by, action, none);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, start);
}
const looked = (t: ImposterTable) =>
	play(
		t,
		NAMES.map((_, seat): [Actor, ImposterAction] => [seat, { type: 'seen' }])
	);
function clued(t: ImposterTable): ImposterTable {
	let out = looked(t);
	for (let turn = imposterTableView(out).turn; turn; turn = imposterTableView(out).turn)
		out = play(out, [[turn.seat, { type: 'said' }]]);
	return out;
}
const votes = (t: ImposterTable, ...cast: number[]) =>
	play(
		t,
		cast.map((seat, by): [Actor, ImposterAction] => [by, { type: 'vote', seat }])
	);
const caught = () => votes(clued(table()), 2, 2, 0, 2);
const caughtOnGrid = () => votes(clued(gridTable()), 1, 0, 0, 0);

describe('what each device is sent', () => {
	it('a card is its own seat’s only, and the table never says who the Imposter is or the word', () => {
		const t = table();
		const { word } = t.game.round;
		expect(imposterSeatView(t, 0).card).toEqual({ imposter: false, word });
		expect(imposterSeatView(t, 2).card).toEqual({ imposter: true, category: 'Animals' });
		for (const at of [t, looked(t), clued(t), votes(clued(t), 2, 2)]) {
			const view = imposterTableView(at);
			expect(view.imposter).toBeUndefined();
			expect(JSON.stringify(view)).not.toContain(word);
			expect(JSON.stringify(imposterSeatView(at, 2))).not.toContain(word);
		}
	});

	it('a word grid goes to every device, the word in it not marked', () => {
		const t = gridTable();
		const view = imposterTableView(t);
		expect(view.grid).toHaveLength(16);
		expect(view.grid).toContain(t.game.round.word);
		expect(view.word).toBeUndefined();
		expect(imposterSeatView(t, 0).card.word).toBeUndefined();
	});

	it('votes stay hidden while they come in, but for how many', () => {
		const t = votes(clued(table()), 2, 2);
		expect(imposterTableView(t).voted).toBe(2);
		expect(imposterSeatView(t, 0).vote).toBe(2);
		expect(imposterSeatView(t, 3).vote).toBeUndefined();
	});

	it('a caught Imposter is named, the word only once they have guessed', () => {
		const t = caught();
		expect(imposterTableView(t).imposter).toBe(2);
		expect(imposterTableView(t).word).toBeUndefined();
		const guessed = play(t, [[2, { type: 'guess', word: 'Teapot' }]]);
		expect(imposterTableView(guessed).word).toBe(t.game.round.word);
	});
});

describe('the clues', () => {
	it('start once everyone has seen their card, and each player passes on their own', () => {
		const two = play(table(2), [[0, { type: 'seen' }]]);
		expect(imposterTableView(two)).toMatchObject({ phase: 'deal', seen: [0] });
		expect(imposterWaitingOn(two)).toEqual([1, 2, 3]);

		const t = looked(table(2));
		expect(imposterTableView(t).turn).toEqual({ seat: 1, round: 1 });
		expect(imposterAct(t, 0, { type: 'said' }, none)).toBe('turn');
		const after = play(t, [
			[1, { type: 'said' }],
			[2, { type: 'said' }]
		]);
		expect(imposterTableView(after)).toMatchObject({ said: [1, 2], turn: { seat: 3, round: 1 } });
		expect(imposterWaitingOn(after)).toEqual([3]);
	});
});

describe('the vote', () => {
	it('counts once everyone has voted, and may change until then', () => {
		const t = play(votes(clued(table()), 1, 2, 0), [[0, { type: 'vote', seat: 2 }]]);
		expect(imposterWaitingOn(t)).toEqual([3]);
		expect(play(t, [[3, { type: 'vote', seat: 2 }]]).game.round).toMatchObject({
			phase: 'guess',
			accused: 2
		});
	});

	it('a tie, or someone else, lets the Imposter get away', () => {
		const tied = votes(clued(table()), 2, 2, 0, 0);
		expect(tied.game.round).toMatchObject({ accused: null, outcome: 'escaped' });
		expect(imposterTableView(tied).end?.added).toEqual([0, 0, 2, 0]);
		expect(votes(clued(table()), 1, 0, 0, 0).game.round.outcome).toBe('escaped');
	});

	it('no one votes for themselves, nor before the clues are done', () => {
		expect(imposterAct(clued(table()), 1, { type: 'vote', seat: 1 }, none)).toBe('vote');
		expect(imposterAct(looked(table()), 1, { type: 'vote', seat: 2 }, none)).toBe('phase');
	});
});

describe('the caught Imposter’s last guess', () => {
	it('the word itself wins at once, whatever its capitals', () => {
		const t = caught();
		const word = ` ${t.game.round.word.toUpperCase()}!`;
		expect(imposterAct(t, 0, { type: 'guess', word }, none)).toBe('seat');
		expect(play(t, [[2, { type: 'guess', word }]]).game.round.outcome).toBe('guessed');
	});

	it('any other guess is marked by anyone but the Imposter', () => {
		const t = play(caught(), [[2, { type: 'guess', word: 'Teapot' }]]);
		expect(imposterAct(t, 2, { type: 'mark', right: true }, none)).toBe('seat');
		expect(imposterSeatView(t, 2).marks).toBe(false);
		expect(imposterWaitingOn(t)).toEqual([0, 1, 3]);
		expect(imposterTableView(play(t, [[0, { type: 'mark', right: false }]])).end).toEqual({
			outcome: 'caught',
			added: [1, 1, 0, 1]
		});
	});

	it('another word of the grid is wrong at once', () => {
		const t = caughtOnGrid();
		const { grid, word } = t.game.round;
		const wrong = grid!.find((w) => w !== word)!;
		expect(play(t, [[0, { type: 'guess', word: wrong }]]).game.round.outcome).toBe('caught');
		expect(play(t, [[0, { type: 'guess', word }]]).game.round.outcome).toBe('guessed');
	});
});

describe('the host', () => {
	it('starts the next round, which a player may not', () => {
		const t = votes(clued(table()), 2, 2, 0, 0);
		expect(imposterAct(t, 0, { type: 'next' }, none)).toBe('host');
		const next = play(t, [['host', { type: 'next' }]]);
		expect(imposterTableView(next)).toMatchObject({
			phase: 'deal',
			seen: [],
			voted: 0,
			points: [0, 0, 2, 0]
		});
	});

	it('goes on without someone who left, whatever the table waits for', () => {
		expect(imposterAct(table(), 0, { type: 'skip' }, none)).toBe('host');
		const skip: [Actor, ImposterAction] = ['host', { type: 'skip' }];
		const clues = play(table(), [skip]);
		expect(clues.game.round.phase).toBe('clues');
		expect(imposterTableView(play(clues, [skip])).turn?.seat).toBe(2);
		// The votes cast count, without whoever hasn't voted.
		expect(play(votes(clued(table()), 2, 2), [skip]).game.round.phase).toBe('guess');
		expect(play(caught(), [skip]).game.round.outcome).toBe('caught');
	});
});

describe('what a device sends', () => {
	it('reads only moves the game has', () => {
		expect(parseImposterAction({ type: 'vote', seat: 1, extra: 1 })).toEqual({
			type: 'vote',
			seat: 1
		});
		expect(parseImposterAction({ type: 'guess', word: '  Tiger ' })).toEqual({
			type: 'guess',
			word: 'Tiger'
		});
		for (const bad of [
			null,
			'seen',
			{ type: 'win' },
			{ type: 'vote', seat: 'Bea' },
			{ type: 'guess', word: ' ' },
			{ type: 'guess', word: 'x'.repeat(41) },
			{ type: 'mark' }
		])
			expect(parseImposterAction(bad)).toBeNull();
	});

	it('a setup is checked for the players who joined', () => {
		expect(parseImposterSetup({ rounds: 2, list: 'animals' }, 4)).toEqual({
			rounds: 2,
			list: 'animals',
			grid: false
		});
		expect(parseImposterSetup({ rounds: 2, list: 'animals' }, 2)).toBeNull();
		expect(parseImposterSetup({ rounds: 9, list: 'animals' }, 4)).toBeNull();
		expect(parseImposterSetup({ rounds: 2, list: 'own', ownWords: ['Tea', 1] }, 4)).toBeNull();
		expect(
			parseImposterSetup({ rounds: 2, list: 'own', ownWords: ['Tea'], grid: true }, 4)
		).toBeNull();
	});
});
