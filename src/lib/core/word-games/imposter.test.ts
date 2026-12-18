/**
 * Imposter, the secret word game: everyone but the Imposter learns the word, one clue word each
 * round the table, then the vote and a caught Imposter's last guess
 * (https://play.gameonfamily.com/imposter/how-to-play/). The points are the app's own.
 */
import { describe, expect, it } from 'vitest';
import {
	cardOf,
	GRID_SIZE,
	clueGiven,
	clueTurn,
	lastGuess,
	nextRound,
	nextToSee,
	readImposter,
	roundPoints,
	seen,
	setupProblem,
	startImposter,
	voted,
	type ImposterGame
} from './imposter.ts';
import { OWN_WORDS } from './table.ts';
import { mergeLists, WORD_LISTS } from './word-lists.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];
/** A fixed sequence of random numbers, repeating. */
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

/** Places, word 0, Imposter Cal (seat 2), Bea (seat 1) first. */
function game(rounds = 2): ImposterGame {
	return startImposter({ players: PLAYERS, rounds, list: 'places' }, sequence(0, 0.5, 0.25));
}

function throughClues(g: ImposterGame): ImposterGame {
	let out = g;
	while (out.round.phase === 'deal') out = seen(out);
	while (out.round.phase === 'clues') out = clueGiven(out);
	return out;
}

describe('Imposter', () => {
	it('deals the word to every player but the Imposter, who learns only the category', () => {
		const g = game();
		const places = WORD_LISTS.find((l) => l.id === 'places');
		expect(g.round.word).toBe(places?.words[0]);
		expect(g.round.imposter).toBe(2);
		expect(cardOf(g, 2)).toEqual({ imposter: true, category: 'Places' });
		expect(cardOf(g, 0)).toEqual({ imposter: false, word: g.round.word });
	});

	it('passes one phone round, each player in turn, then starts the clues', () => {
		let g = game();
		const order: number[] = [];
		for (let next = nextToSee(g); next !== undefined; next = nextToSee(g)) {
			order.push(next);
			g = seen(g);
		}
		expect(order).toEqual([0, 1, 2, 3]);
		expect(g.round.phase).toBe('clues');
	});

	it('takes one clue from each player round the table, for each clue round, then votes', () => {
		let g = game(2);
		while (g.round.phase === 'deal') g = seen(g);
		const turns: string[] = [];
		while (g.round.phase === 'clues') {
			const turn = clueTurn(g);
			turns.push(`${turn?.round}:${PLAYERS[turn?.seat ?? 0]}`);
			g = clueGiven(g);
		}
		expect(turns).toEqual([
			'1:Bea',
			'1:Cal',
			'1:Dee',
			'1:Alex',
			'2:Bea',
			'2:Cal',
			'2:Dee',
			'2:Alex'
		]);
		expect(g.round.phase).toBe('vote');
	});

	it('scores 2 for an Imposter the vote misses, or who escapes a tie', () => {
		const missed = voted(throughClues(game()), 0);
		expect(missed.round).toMatchObject({ outcome: 'escaped', phase: 'done' });
		expect(missed.points).toEqual([0, 0, 2, 0]);
		expect(voted(throughClues(game()), null).points).toEqual([0, 0, 2, 0]);
	});

	it('gives a caught Imposter a last guess: right scores 1, wrong scores everyone else 1', () => {
		const caught = voted(throughClues(game()), 2);
		expect(caught.round.phase).toBe('guess');
		expect(lastGuess(caught, true).points).toEqual([0, 0, 1, 0]);
		const wrong = lastGuess(caught, false);
		expect(wrong.round.outcome).toBe('caught');
		expect(roundPoints(wrong)).toEqual([1, 1, 0, 1]);
	});

	it('keeps the points from round to round, with a new word', () => {
		const first = lastGuess(voted(throughClues(game()), 2), false);
		const second = nextRound(first, sequence(0, 0, 0));
		expect(second.points).toEqual([1, 1, 0, 1]);
		expect(second.round.phase).toBe('deal');
		expect(second.round.word).not.toBe(first.round.word);
		expect(second.used).toHaveLength(2);
	});

	it('draws the host’s own words, with no category for the Imposter', () => {
		const g = startImposter(
			{ players: PLAYERS, rounds: 1, list: OWN_WORDS, ownWords: [' Moon ', 'moon', '', 'Sun'] },
			sequence(0.9, 0, 0)
		);
		expect(g.ownWords).toEqual(['Moon', 'Sun']);
		expect(g.round.word).toBe('Sun');
		expect(cardOf(g, 0)).toEqual({ imposter: true });
	});

	it('starts again from the whole list once every word has been played', () => {
		let g = startImposter(
			{ players: PLAYERS, rounds: 1, list: OWN_WORDS, ownWords: ['Moon', 'Sun'] },
			sequence(0)
		);
		g = nextRound(g, sequence(0));
		g = nextRound(g, sequence(0));
		expect(g.round.word).toBe('Moon');
		expect(g.used).toEqual(['Moon']);
	});

	it('needs 3 or more players with different names, and a word to draw', () => {
		expect(setupProblem({ players: ['A', 'B'], rounds: 2, list: 'food' })).toBe('players');
		expect(setupProblem({ players: ['A', 'b', 'B'], rounds: 2, list: 'food' })).toBe('names');
		expect(setupProblem({ players: ['A', ' ', 'C'], rounds: 2, list: 'food' })).toBe('names');
		expect(setupProblem({ players: PLAYERS, rounds: 2, list: OWN_WORDS, ownWords: [' '] })).toBe(
			'words'
		);
		expect(setupProblem({ players: PLAYERS, rounds: 2, list: 'nope' })).toBe('list');
		expect(setupProblem({ players: PLAYERS, rounds: 2, list: 'food' })).toBeUndefined();
		expect(() => startImposter({ players: ['A'], rounds: 1, list: 'food' })).toThrow();
	});

	it('reads back a saved game, and no game from another format', () => {
		const g = game();
		expect(readImposter(JSON.parse(JSON.stringify(g)))).toEqual(g);
		expect(readImposter({ ...g, format: 2 })).toBeUndefined();
		expect(readImposter('x')).toBeUndefined();
	});

	it('lays out a word grid of 16 different words from the list, the secret word among them', () => {
		// The Chameleon: "the Chameleon can only make an educated guess based on the 16 words"
		// (https://bigpotato.com/blog/how-to-play-the-chameleon-instructions).
		const g = startImposter({ players: PLAYERS, rounds: 1, list: 'places', grid: true });
		const places = WORD_LISTS.find((l) => l.id === 'places')?.words ?? [];
		expect(g.round.grid).toHaveLength(GRID_SIZE);
		expect(new Set(g.round.grid).size).toBe(GRID_SIZE);
		expect(g.round.grid).toContain(g.round.word);
		expect(g.round.grid?.every((w) => places.includes(w))).toBe(true);
		// Each round gets its own grid; without the option there is none.
		const next = nextRound(g).round;
		expect(next.grid).toContain(next.word);
		expect(game().round.grid).toBeUndefined();
	});

	it('needs 16 words for a word grid', () => {
		const own = Array.from({ length: 15 }, (_, i) => `Word ${i}`);
		const setup = { players: PLAYERS, rounds: 1, list: OWN_WORDS, grid: true };
		expect(setupProblem({ ...setup, ownWords: own })).toBe('grid');
		expect(setupProblem({ ...setup, ownWords: [...own, 'One more'] })).toBeUndefined();
		expect(setupProblem({ ...setup, grid: false, ownWords: own })).toBeUndefined();
	});
});

describe('word lists', () => {
	it('each has an id, a name and at least a word grid of different words', () => {
		for (const list of WORD_LISTS) {
			expect(list.id).toMatch(/^[a-z-]+$/);
			expect(list.name).not.toBe('');
			expect(list.words.length).toBeGreaterThanOrEqual(16);
			expect(new Set(list.words.map((w) => w.toLowerCase())).size).toBe(list.words.length);
		}
		expect(new Set(WORD_LISTS.map((l) => l.id)).size).toBe(WORD_LISTS.length);
	});

	it('generated words join the own list of the same id, after its words', () => {
		const merged = mergeLists(
			[{ id: 'animals', name: 'Animals', words: ['Owl', 'Bee'] }],
			[
				{ id: 'animals', name: 'Animals', words: ['Dog', 'owl'] },
				{ id: 'movies', name: 'Movies', words: ['Jaws'] }
			]
		);
		expect(merged).toEqual([
			{ id: 'animals', name: 'Animals', words: ['Owl', 'Bee', 'Dog'] },
			{ id: 'movies', name: 'Movies', words: ['Jaws'] }
		]);
	});
});
