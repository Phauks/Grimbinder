/**
 * The secret word games played from their files (`rules.ts`), each by its own published rules:
 * Imposter (https://play.gameonfamily.com/imposter/how-to-play/; the points are the app's own),
 * Undercover (https://yanstarstudio.com/undercover-how-to-play) and A Fake Artist Goes to New
 * York (https://rulespal.com/a-fake-artist-goes-to-new-york/rulebook).
 */
import { wordRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import {
	cardOf,
	cardSeats,
	clueGiven,
	clueTurn,
	gameWinners,
	guessed,
	lineDrawn,
	MASTER,
	nextClues,
	nextRound,
	nextToSee,
	readClues,
	roundPoints,
	roundWinners,
	seen,
	setupProblem,
	startClues,
	stillIn,
	voted,
	wordWritten,
	type ClueGame,
	type ClueSetup
} from './clues.ts';
import { OWN_WORDS } from './table.ts';
import { WORD_LISTS } from './word-lists.ts';

/** A fixed sequence of random numbers, repeating. */
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

function toVote(g: ClueGame): ClueGame {
	let out = g;
	while (out.round.phase === 'deal') out = seen(out);
	while (out.round.phase === 'clues') out = clueGiven(out);
	return out;
}

/** The order players see their cards in, and the game once all have. */
function dealt(g: ClueGame): { order: number[]; after: ClueGame } {
	const order: number[] = [];
	let after = g;
	for (let next = nextToSee(after); next !== undefined; next = nextToSee(after)) {
		order.push(next);
		after = seen(after);
	}
	return { order, after };
}

/** Whose turn each clue is, as `round:seat`. */
function turns(g: ClueGame, give = clueGiven): string[] {
	const out: string[] = [];
	for (let at = g, turn = clueTurn(at); turn; turn = clueTurn(at)) {
		out.push(`${turn.round}:${turn.seat}`);
		at = give(at);
	}
	return out;
}

describe('Imposter', () => {
	const RULES = wordRules('imposter');
	const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];
	const SETUP: ClueSetup = { players: PLAYERS, rounds: 2, counts: {}, list: 'places' };

	/** Places, word 0, Imposter Cal (seat 2), Bea (seat 1) first. */
	const game = () => startClues(RULES, SETUP, sequence(0, 0.5, 0.25));

	it('deals the word to every player but the Imposter, who learns only the category', () => {
		const g = game();
		const places = WORD_LISTS.find((l) => l.id === 'places');
		expect(g.round.word).toBe(places?.words[0]);
		expect(g.round.roles).toEqual(['player', 'player', 'imposter', 'player']);
		expect(cardOf(g, 2)).toEqual({ role: 'imposter', category: 'Places' });
		expect(cardOf(g, 0)).toEqual({ word: g.round.word, category: 'Places' });
	});

	it('takes one clue from each player round the table, for each clue round, then votes', () => {
		const { order, after } = dealt(game());
		expect(order).toEqual([0, 1, 2, 3]);
		expect(turns(after)).toEqual(['1:1', '1:2', '1:3', '1:0', '2:1', '2:2', '2:3', '2:0']);
		expect(toVote(after).round.phase).toBe('vote');
	});

	it('scores 2 for an Imposter the vote misses, or who escapes a tie', () => {
		const missed = voted(toVote(game()), 0);
		expect(missed.round).toMatchObject({ outcome: 'escaped', phase: 'done' });
		expect(missed.points).toEqual([0, 0, 2, 0]);
		expect(voted(toVote(game()), null).points).toEqual([0, 0, 2, 0]);
	});

	it('gives a caught Imposter a last guess: right scores 1, wrong scores everyone else 1', () => {
		const caught = voted(toVote(game()), 2);
		expect(caught.round.phase).toBe('guess');
		expect(guessed(caught, true).points).toEqual([0, 0, 1, 0]);
		const wrong = guessed(caught, false);
		expect(wrong.round.outcome).toBe('caught');
		expect(roundPoints(wrong)).toEqual([1, 1, 0, 1]);
	});

	it('keeps the points from round to round, with a new word, and no one ever wins the game', () => {
		const first = guessed(voted(toVote(game()), 2), false);
		const second = nextRound(first, sequence(0));
		expect(second.points).toEqual([1, 1, 0, 1]);
		expect(second.round.phase).toBe('deal');
		expect(second.round.word).not.toBe(first.round.word);
		expect(second.used).toHaveLength(2);
		expect(gameWinners({ ...second, points: [9, 0, 0, 0] })).toEqual([]);
	});

	it('draws the host’s own words, with no category, and all of them again once played', () => {
		const own = { ...SETUP, list: OWN_WORDS, ownWords: [' Moon ', 'moon', '', 'Sun'] };
		let g = startClues(RULES, own, sequence(0.9, 0, 0));
		expect(g.ownWords).toEqual(['Moon', 'Sun']);
		expect(g.round.word).toBe('Sun');
		expect(cardOf(g, 0)).toEqual({ role: 'imposter' });
		g = nextRound(nextRound(g, sequence(0)), sequence(0));
		expect(g.round.word).toBe('Moon');
		expect(g.used).toEqual(['Moon']);
	});

	it('lays out a word grid of 16 different words from the list, the secret word among them', () => {
		// The Chameleon: "the Chameleon can only make an educated guess based on the 16 words"
		// (https://bigpotato.com/blog/how-to-play-the-chameleon-instructions).
		const g = startClues(RULES, { ...SETUP, grid: true });
		const places = WORD_LISTS.find((l) => l.id === 'places')?.words ?? [];
		expect(g.round.grid).toHaveLength(16);
		expect(new Set(g.round.grid).size).toBe(16);
		expect(g.round.grid).toContain(g.round.word);
		expect(g.round.grid?.every((w) => places.includes(w))).toBe(true);
		// Each round gets its own grid; without the option there is none.
		const next = nextRound(g).round;
		expect(next.grid).toContain(next.word);
		expect(game().round.grid).toBeUndefined();
	});

	it('names what keeps a setup from starting', () => {
		const problem = (changes: Partial<ClueSetup>) => setupProblem(RULES, { ...SETUP, ...changes });
		expect(problem({})).toBeUndefined();
		expect(problem({ players: ['A', 'B'] })).toBe('players');
		expect(problem({ players: ['A', 'b', 'B'] })).toBe('names');
		expect(problem({ players: ['A', ' ', 'C'] })).toBe('names');
		expect(problem({ list: OWN_WORDS, ownWords: [' '] })).toBe('words');
		expect(problem({ list: 'nope' })).toBe('list');
		// No one writes the word in Imposter.
		expect(problem({ list: MASTER })).toBe('list');
		const own = Array.from({ length: 15 }, (_, i) => `Word ${i}`);
		expect(problem({ list: OWN_WORDS, ownWords: own, grid: true })).toBe('grid');
		expect(problem({ list: OWN_WORDS, ownWords: [...own, 'More'], grid: true })).toBeUndefined();
		expect(problem({ list: OWN_WORDS, ownWords: own })).toBeUndefined();
		expect(() => startClues(RULES, { ...SETUP, players: ['A'] })).toThrow();
	});

	it('reads back a saved game, and none of another game or format', () => {
		const g = game();
		expect(readClues(JSON.parse(JSON.stringify(g)), 'imposter')).toEqual(g);
		expect(readClues(g, 'undercover')).toBeUndefined();
		expect(readClues({ ...g, format: 1 }, 'imposter')).toBeUndefined();
		expect(readClues('x', 'imposter')).toBeUndefined();
	});
});

describe('Undercover', () => {
	const RULES = wordRules('undercover');
	const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay'];
	const SETUP: ClueSetup = {
		players: PLAYERS,
		rounds: 1,
		counts: { undercover: 1, 'mr-white': 1 },
		list: OWN_WORDS,
		ownWords: ['Dog', 'Wolf']
	};
	const NO_WHITE = { undercover: 1, 'mr-white': 0 };

	/** Dog then Wolf; Cal (seat 2) Undercover, Fay (seat 5) Mr. White, Alex first. */
	const game = (counts = SETUP.counts) =>
		startClues(RULES, { ...SETUP, counts }, sequence(0, 0, 0.4, 0.99, 0));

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
		expect(cardOf(g, 5)).toEqual({ role: 'mr-white' });
	});

	it('Mr. White never gives the first clue', () => {
		// Any player but Fay, whatever is drawn, and no one next to a first player who is out.
		const g = startClues(RULES, SETUP, sequence(0, 0, 0.4, 0.99, 0.999));
		expect(g.round.first).toBe(4);
		expect(nextClues(voted(toVote(g), 4)).round.first).toBe(0);
	});

	it('takes one clue from everyone still in, and a vote puts one out', () => {
		const { order, after } = dealt(game());
		expect(order).toEqual([0, 1, 2, 3, 4, 5]);
		expect(turns(after)).toEqual(['1:0', '1:1', '1:2', '1:3', '1:4', '1:5']);
		let g = voted(toVote(after), 0);
		expect(g.round).toMatchObject({ phase: 'out', out: [0] });
		g = nextClues(g);
		expect(g.round.turn).toBe(2);
		expect(stillIn(g)).toEqual([1, 2, 3, 4, 5]);
		expect(turns(g)).toEqual(['1:1', '1:2', '1:3', '1:4', '1:5']);
	});

	it('puts no one out on a tied vote', () => {
		expect(voted(toVote(game()), null).round).toMatchObject({ phase: 'out', out: [] });
	});

	it('gives Mr. White, voted out, one guess at the word: right wins it alone', () => {
		// "if the group votes Mr. White out, they get one chance to guess the secret word"
		const g = voted(toVote(game()), 5);
		expect(g.round.phase).toBe('guess');
		const right = guessed(g, true);
		expect(right.round).toMatchObject({ phase: 'done', outcome: 'guessed' });
		expect(roundWinners(right)).toEqual([5]);
		expect(guessed(g, false).round.phase).toBe('out');
	});

	it('the Civilians win once every Undercover and Mr. White is out', () => {
		let g = guessed(voted(toVote(game()), 5), false);
		g = voted(toVote(nextClues(g)), 2);
		expect(g.round).toMatchObject({ phase: 'done', outcome: 'caught' });
		expect(roundWinners(g)).toEqual([0, 1, 3, 4]);
	});

	it('the Undercover side wins once one Civilian is left', () => {
		let g = toVote(game(NO_WHITE));
		for (const seat of [0, 1, 3]) g = toVote(nextClues(voted(g, seat)));
		g = voted(g, 4);
		expect(g.round).toMatchObject({ phase: 'done', outcome: 'escaped' });
		expect(roundWinners(g)).toEqual([2]);
		expect(g.points).toEqual([0, 0, 0, 0, 0, 0]);
	});

	it('needs more Civilians than the rest, two at least, and two words to draw', () => {
		const problem = (changes: Partial<ClueSetup>) =>
			setupProblem(RULES, { ...SETUP, list: 'animals', ...changes });
		const four = PLAYERS.slice(0, 4);
		expect(problem({ players: four })).toBe('roles');
		expect(problem({ players: four, counts: NO_WHITE })).toBeUndefined();
		expect(problem({ counts: { undercover: 3, 'mr-white': 1 } })).toBe('roles');
		expect(problem({ counts: { undercover: 0, 'mr-white': 1 } })).toBe('roles');
		expect(problem({ list: OWN_WORDS, ownWords: ['Dog'] })).toBe('pair');
	});

	it('starts a new round with everyone back in', () => {
		const g = nextRound(voted(toVote(game()), 0));
		expect(g.round).toMatchObject({ out: [], turn: 1, phase: 'deal' });
	});
});

describe('A Fake Artist Goes to New York', () => {
	const RULES = wordRules('fake-artist');
	const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
	const SETUP: ClueSetup = { players: PLAYERS, rounds: 2, counts: {}, list: 'animals' };

	/** Animals: Fake Artist Cal (seat 2), Bea (seat 1) draws first. */
	const game = () => startClues(RULES, SETUP, sequence(0, 0.5, 0.25));
	/** Question Master Alex (seat 0), Fake Artist Dee (seat 3). */
	const masterGame = () => startClues(RULES, { ...SETUP, list: MASTER }, sequence(0, 0.5));
	const written = () => wordWritten(masterGame(), ' Food ', ' Pizza ');

	it('deals the word to every artist but the Fake Artist, who learns only the category', () => {
		const g = game();
		expect(cardOf(g, 2)).toEqual({ role: 'fake', category: 'Animals' });
		expect(cardOf(g, 0)).toEqual({ category: 'Animals', word: g.round.word });
	});

	it('the Question Master writes the word, and neither draws nor holds a card', () => {
		// Rulebook: "Cannot participate in drawing."
		expect(masterGame().round).toMatchObject({ master: 0, phase: 'word' });
		const g = written();
		expect(g.round).toMatchObject({ category: 'Food', word: 'Pizza', phase: 'deal' });
		expect(cardSeats(g)).toEqual([1, 2, 3, 4]);
		expect(cardOf(g, 0)).toBeUndefined();
		expect(dealt(g).order).toEqual([1, 2, 3, 4]);
	});

	it('each artist makes one mark per turn, round the table, for two laps', () => {
		// Rulebook: "Make one mark per turn on the same piece of paper."
		// Rulebook: "This continues for two rounds."
		const { after } = dealt(game());
		const draw = (at: ClueGame) => lineDrawn(at, [0.25, 0.5, 0.5, 20, -3, 2, 0.1]);
		expect(turns(after, draw)).toEqual([
			'1:1',
			'1:2',
			'1:3',
			'1:4',
			'1:0',
			'2:1',
			'2:2',
			'2:3',
			'2:4',
			'2:0'
		]);
		expect(draw(after).round.strokes).toEqual([{ seat: 1, points: [0.25, 0.5, 0.5, 8, 0, 1] }]);
	});

	it('a tie for the most pointing lets the Fake Artist go, and they score with the Question Master', () => {
		// Rulebook: "(Not pointed to the most or has received the same number of votes as other artists.)"
		// Rulebook: "Fake artist and QM win. The fake artist and QM earn 2 points each."
		const g = voted(toVote(written()), null);
		expect(g.round.outcome).toBe('escaped');
		expect(roundPoints(g)).toEqual([2, 0, 0, 2, 0]);
	});

	it('a caught Fake Artist names the drawing once; right still wins', () => {
		// Rulebook: "The fake artist can only answer once."
		const g = voted(toVote(game()), 2);
		expect(g.round.phase).toBe('guess');
		expect(guessed(g, true).points).toEqual([0, 0, 2, 0, 0]);
		expect(guessed(voted(toVote(written()), 3), true).points).toEqual([2, 0, 0, 2, 0]);
	});

	it('a caught Fake Artist who names it wrong gives every artist a point', () => {
		// Rulebook: "Artists win. Only the artists earn 1 point each."
		const g = guessed(voted(toVote(written()), 3), false);
		expect(g.points).toEqual([0, 1, 1, 0, 1]);
	});

	it('the first to 5 points wins, and the Question Master passes to the left', () => {
		// Rulebook: "The first player to earn 5 points is the winner."
		// Rulebook: "the person to the left of the QM becomes the next QM."
		const g = masterGame();
		expect(gameWinners(g)).toEqual([]);
		expect(nextRound(g, sequence(0)).round.master).toBe(1);
		expect(gameWinners({ ...g, points: [5, 3, 5, 0, 0] })).toEqual([0, 2]);
	});

	it('needs three artists besides a Question Master', () => {
		expect(setupProblem(RULES, { ...SETUP, players: ['A', 'B', 'C'], list: MASTER })).toBe(
			'players'
		);
		expect(setupProblem(RULES, { ...SETUP, players: ['A', 'B', 'C'] })).toBeUndefined();
	});
});
