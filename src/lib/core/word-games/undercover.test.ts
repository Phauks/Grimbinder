/**
 * Undercover: the Civilians share a word, the Undercover holds a near one and Mr. White none;
 * each clue round ends with one player voted out, until a side has won. Rules as
 * https://yanstarstudio.com/undercover-how-to-play describes them.
 */
import { describe, expect, it } from 'vitest';
import {
	cardOf,
	clueGiven,
	clueTurn,
	mrWhiteGuessed,
	nextClueRound,
	nextRound,
	nextToSee,
	readUndercover,
	seen,
	setupProblem,
	startUndercover,
	stillIn,
	voted,
	type UndercoverGame
} from './undercover.ts';
import { OWN_WORDS } from './table.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay'];
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

/** Own words Dog then Wolf; Cal (seat 2) Undercover, Fay (seat 5) Mr. White, Alex first. */
function game(mrWhite = true): UndercoverGame {
	return startUndercover(
		{ players: PLAYERS, list: OWN_WORDS, ownWords: ['Dog', 'Wolf'], undercovers: 1, mrWhite },
		sequence(0, 0, 0.4, 0.99, 0)
	);
}

function toVote(g: UndercoverGame): UndercoverGame {
	let out = g;
	while (out.round.phase === 'deal') out = seen(out);
	while (out.round.phase === 'clues') out = clueGiven(out);
	return out;
}

describe('Undercover', () => {
	it('deals the Civilians one word, the Undercover a near one, and Mr. White none', () => {
		// "Civilians receiving the same secret word, Undercovers receiving a slightly different
		// word, and Mr. White receiving none" (yanstarstudio.com/undercover-how-to-play).
		const g = game();
		expect(g.round.roles).toEqual([
			'civilian',
			'civilian',
			'undercover',
			'civilian',
			'civilian',
			'mr-white'
		]);
		expect(cardOf(g, 0)).toEqual({ word: 'Dog' });
		expect(cardOf(g, 2)).toEqual({ word: 'Wolf' });
		expect(cardOf(g, 5)).toEqual({});
		expect(g.round.first).toBe(0);
	});

	it('passes one phone round, then every player still in gives one clue, then the vote', () => {
		let g = game();
		const order: number[] = [];
		for (let next = nextToSee(g); next !== undefined; next = nextToSee(g)) {
			order.push(next);
			g = seen(g);
		}
		expect(order).toEqual([0, 1, 2, 3, 4, 5]);
		const clues: number[] = [];
		while (g.round.phase === 'clues') {
			clues.push(clueTurn(g) ?? -1);
			g = clueGiven(g);
		}
		expect(clues).toEqual([0, 1, 2, 3, 4, 5]);
		expect(g.round.phase).toBe('vote');
	});

	it('shows a voted-out Civilian, then the next clue round skips them', () => {
		let g = voted(toVote(game()), 0);
		expect(g.round.phase).toBe('out');
		expect(g.round.out).toEqual([0]);
		g = nextClueRound(g);
		expect(g.round.clueRound).toBe(2);
		expect(stillIn(g)).toEqual([1, 2, 3, 4, 5]);
		expect(clueTurn(g)).toBe(1);
	});

	it('puts no one out on a tied vote', () => {
		const g = voted(toVote(game()), null);
		expect(g.round.phase).toBe('out');
		expect(g.round.out).toEqual([]);
	});

	it('gives Mr. White, voted out, one guess at the word: right wins it alone', () => {
		// "if the group votes Mr. White out, they get one chance to guess the secret word"
		const g = voted(toVote(game()), 5);
		expect(g.round.phase).toBe('guess');
		expect(mrWhiteGuessed(g, true).round).toMatchObject({ phase: 'done', winner: 'mr-white' });
		expect(mrWhiteGuessed(g, false).round.phase).toBe('out');
	});

	it('the Civilians win once every Undercover and Mr. White is out', () => {
		let g = mrWhiteGuessed(voted(toVote(game()), 5), false);
		g = voted(toVote(nextClueRound(g)), 2);
		expect(g.round).toMatchObject({ phase: 'done', winner: 'civilians' });
	});

	it('the Undercover side wins once one Civilian is left', () => {
		let g = toVote(game(false));
		for (const seat of [0, 1, 3]) g = toVote(nextClueRound(voted(g, seat)));
		g = voted(g, 4);
		expect(g.round).toMatchObject({ phase: 'done', winner: 'undercover' });
	});

	it('needs more Civilians than the rest, two at least, and two words to draw', () => {
		const setup = { players: PLAYERS.slice(0, 4), list: 'animals', undercovers: 1, mrWhite: true };
		expect(setupProblem(setup)).toBe('roles');
		expect(setupProblem({ ...setup, mrWhite: false })).toBeUndefined();
		expect(setupProblem({ ...setup, players: PLAYERS, undercovers: 3 })).toBe('roles');
		expect(setupProblem({ ...setup, list: OWN_WORDS, ownWords: ['Dog'], mrWhite: false })).toBe(
			'pair'
		);
	});

	it('starts a new round with new words and everyone back in', () => {
		const g = nextRound(voted(toVote(game()), 0));
		expect(g.round.out).toEqual([]);
		expect(g.round.phase).toBe('deal');
	});

	it('reads back a saved game, and no game from another format', () => {
		const g = game();
		expect(readUndercover(JSON.parse(JSON.stringify(g)))).toEqual(g);
		expect(readUndercover({ ...g, format: 2 })).toBeUndefined();
	});
});
