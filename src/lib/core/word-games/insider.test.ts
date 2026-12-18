/**
 * Insider: the Master answers yes, no or I don't know; the hidden Insider knows the word too;
 * a vote on the finder, then pointing at the Insider. Rules as
 * https://rulespal.com/insider/rulebook gives them.
 */
import { describe, expect, it } from 'vitest';
import {
	canGuess,
	canPoint,
	cardOf,
	found,
	guesserVote,
	nextRound,
	pointed,
	readInsider,
	seen,
	setupProblem,
	startClock,
	startInsider,
	timeUp,
	type InsiderGame
} from './insider.ts';
import { clockLeft, OWN_WORDS } from './table.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

/** Word Pancake, Alex (seat 0) the Master, Cal (seat 2) the Insider, 5 minutes. */
function game(): InsiderGame {
	let g = startInsider(
		{ players: PLAYERS, list: OWN_WORDS, ownWords: ['Pancake'], seconds: 300 },
		sequence(0, 0, 0.25)
	);
	while (g.round.phase === 'deal') g = seen(g);
	return g;
}

describe('Insider', () => {
	it('shows the word to the Master and the Insider only', () => {
		// "Master (knows the Theme), Insider (sees the Theme at setup), Commons"
		const g = game();
		expect(cardOf(g, 0)).toEqual({ role: 'master', word: 'Pancake' });
		expect(cardOf(g, 2)).toEqual({ role: 'insider', word: 'Pancake' });
		expect(cardOf(g, 1)).toEqual({ role: 'common' });
		expect(g.round.phase).toBe('ask');
		expect(canGuess(g)).toEqual([1, 2, 3, 4]);
	});

	it('loses the round for everyone when time runs out', () => {
		const g = timeUp(startClock(game(), 0));
		expect(g.round).toMatchObject({ outcome: 'lost', phase: 'done' });
	});

	it('stops the clock when the word is found', () => {
		const g = found(startClock(game(), 0), 3, 60_000);
		expect(g.round).toMatchObject({ guesser: 3, phase: 'guesser' });
		expect(clockLeft(g.round.clock, 999_999)).toBe(4 * 60_000);
	});

	it('the finder voted the Insider: caught if they are, the Insider wins if not', () => {
		expect(guesserVote(found(game(), 2, 0), true).round.outcome).toBe('caught');
		expect(guesserVote(found(game(), 3, 0), true).round.outcome).toBe('framed');
	});

	it('the finder cleared: the Insider escapes if it was them, else the table points', () => {
		expect(guesserVote(found(game(), 2, 0), false).round.outcome).toBe('escaped');
		const g = guesserVote(found(game(), 3, 0), false);
		expect(g.round.phase).toBe('point');
		expect(canPoint(g)).toEqual([1, 2, 4]);
		expect(pointed(g, 2).round.outcome).toBe('caught');
		expect(pointed(g, 1).round.outcome).toBe('escaped');
	});

	it('needs 4 players: the Master, the Insider and two others at least', () => {
		expect(setupProblem({ players: ['A', 'B', 'C'], list: 'food', seconds: 300 })).toBe('players');
		expect(setupProblem({ players: PLAYERS, list: OWN_WORDS, ownWords: [], seconds: 300 })).toBe(
			'words'
		);
	});

	it('passes the Master on round the table each round', () => {
		expect(nextRound(timeUp(game())).round.master).toBe(1);
	});

	it('reads back a saved game, and no game from another format', () => {
		const g = game();
		expect(readInsider(JSON.parse(JSON.stringify(g)))).toEqual(g);
		expect(readInsider({ ...g, format: 1 })).toBeUndefined();
	});
});
