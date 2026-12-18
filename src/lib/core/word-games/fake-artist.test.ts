/**
 * A Fake Artist Goes to New York, by its rulebook
 * (https://rulespal.com/a-fake-artist-goes-to-new-york/rulebook).
 */
import { describe, expect, it } from 'vitest';
import {
	artists,
	cardOf,
	drawTurn,
	lineDrawn,
	MASTER,
	named,
	nextRound,
	nextToSee,
	pointed,
	readFakeArtist,
	roundPoints,
	seen,
	setupProblem,
	startFakeArtist,
	winners,
	wordWritten,
	type FakeArtistGame
} from './fake-artist.ts';
import { OWN_WORDS } from './table.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

/** Animals from the app's lists: Fake Artist Cal (seat 2), Bea (seat 1) draws first. */
function game(laps = 2): FakeArtistGame {
	return startFakeArtist({ players: PLAYERS, laps, list: 'animals' }, sequence(0.5, 0.25, 0));
}

/** A Question Master game: Question Master Alex (seat 0), Fake Artist Dee (seat 3). */
function masterGame(): FakeArtistGame {
	return startFakeArtist({ players: PLAYERS, laps: 2, list: MASTER }, sequence(0, 0.5));
}

function throughDrawing(g: FakeArtistGame): FakeArtistGame {
	let out = g;
	while (out.round.phase === 'deal') out = seen(out);
	while (out.round.phase === 'draw') out = lineDrawn(out, [0, 0, 0.5, 0.1, 0.1, 0.5]);
	return out;
}

describe('A Fake Artist Goes to New York', () => {
	it('deals the word to every artist but the Fake Artist, who learns only the category', () => {
		const g = game();
		expect(g.round.fake).toBe(2);
		expect(g.round.word).not.toBe('');
		expect(cardOf(g, 2)).toEqual({ fake: true, category: 'Animals' });
		expect(cardOf(g, 0)).toEqual({ fake: false, category: 'Animals', word: g.round.word });
	});

	it('the Question Master writes the word, and neither draws nor holds a card', () => {
		// Rulebook: "Cannot participate in drawing."
		let g = masterGame();
		expect(g.round.master).toBe(0);
		expect(g.round.phase).toBe('word');
		g = wordWritten(g, ' Food ', ' Pizza ');
		expect(g.round).toMatchObject({ category: 'Food', word: 'Pizza', phase: 'deal' });
		expect(artists(g)).toEqual([1, 2, 3, 4]);
		const order: number[] = [];
		for (let next = nextToSee(g); next !== undefined; next = nextToSee(g)) {
			order.push(next);
			g = seen(g);
		}
		expect(order).toEqual([1, 2, 3, 4]);
		expect(g.round.phase).toBe('draw');
	});

	it('each artist makes one mark per turn, round the table, for two laps', () => {
		// Rulebook: "Make one mark per turn on the same piece of paper."
		// Rulebook: "This continues for two rounds."
		let g = game();
		while (g.round.phase === 'deal') g = seen(g);
		const turns: string[] = [];
		while (g.round.phase === 'draw') {
			const turn = drawTurn(g);
			turns.push(`${turn?.seat}:${turn?.lap}`);
			g = lineDrawn(g, [0.25, 0.5, 0.5, 20, -3, 2, 0.1]);
		}
		expect(turns).toEqual(['1:1', '2:1', '3:1', '4:1', '0:1', '1:2', '2:2', '3:2', '4:2', '0:2']);
		expect(g.round.strokes[0]).toEqual({ seat: 1, points: [0.25, 0.5, 0.5, 8, 0, 1] });
		expect(g.round.phase).toBe('vote');
	});

	it('a tie for the most pointing lets the Fake Artist go, and they score with the Question Master', () => {
		// Rulebook: "(Not pointed to the most or has received the same number of votes as other artists.)"
		// Rulebook: "Fake artist and QM win. The fake artist and QM earn 2 points each."
		let g = throughDrawing(wordWritten(masterGame(), 'Food', 'Pizza'));
		g = pointed(g, null);
		expect(g.round.outcome).toBe('escaped');
		expect(roundPoints(g)).toEqual([2, 0, 0, 2, 0]);
	});

	it('a caught Fake Artist names the drawing once; right still wins', () => {
		// Rulebook: "The fake artist can only answer once."
		let g = pointed(throughDrawing(game()), 2);
		expect(g.round.phase).toBe('guess');
		g = named(g, true);
		expect(g.round.outcome).toBe('guessed');
		expect(g.points).toEqual([0, 0, 2, 0, 0]);
	});

	it('a caught Fake Artist who names it wrong gives every artist a point', () => {
		// Rulebook: "Artists win. Only the artists earn 1 point each."
		const g = named(pointed(throughDrawing(wordWritten(masterGame(), 'Food', 'Pizza')), 3), false);
		expect(g.points).toEqual([0, 1, 1, 0, 1]);
	});

	it('the first to 5 points wins, and the Question Master passes to the left', () => {
		// Rulebook: "The first player to earn 5 points is the winner."
		// Rulebook: "the person to the left of the QM becomes the next QM."
		let g = masterGame();
		expect(winners(g)).toEqual([]);
		g = nextRound(g, sequence(0));
		expect(g.round.master).toBe(1);
		expect(winners({ ...g, points: [5, 3, 5, 0, 0] })).toEqual([0, 2]);
	});

	it('draws a new word each round from the host’s own words', () => {
		let g = startFakeArtist(
			{ players: PLAYERS, laps: 1, list: OWN_WORDS, ownWords: ['Kite', 'kite', ' Moon '] },
			sequence(0)
		);
		expect(g.ownWords).toEqual(['Kite', 'Moon']);
		const first = g.round.word;
		g = nextRound(g, sequence(0));
		expect([first, g.round.word].sort()).toEqual(['Kite', 'Moon']);
		expect(g.round.category).toBeUndefined();
	});

	it('names what keeps a setup from starting', () => {
		expect(setupProblem({ players: PLAYERS, laps: 2, list: 'animals' })).toBeUndefined();
		expect(setupProblem({ players: ['A', 'B', 'C'], laps: 2, list: MASTER })).toBe('players');
		expect(setupProblem({ players: PLAYERS, laps: 2, list: OWN_WORDS })).toBe('words');
		expect(setupProblem({ players: PLAYERS, laps: 2, list: 'nope' })).toBe('list');
	});

	it('reads back only a game in its own format', () => {
		const g = game();
		expect(readFakeArtist(JSON.parse(JSON.stringify(g)))).toEqual(g);
		expect(readFakeArtist({ ...g, format: 0 })).toBeUndefined();
	});
});
