/**
 * Spyfall: everyone but the Spy knows the place and a role there; questions on a clock, one
 * accusation each, the Spy's guess, and the turns of accusing once time is up. Rules and points
 * as https://gamerules.com/rules/spyfall/ gives them.
 */
import { describe, expect, it } from 'vitest';
import {
	accusationVote,
	accuse,
	answered,
	canAccuse,
	canAsk,
	cardOf,
	finalAccusation,
	guessPlace,
	nextRound,
	readSpyfall,
	seen,
	setupProblem,
	SPYFALL_PLACES,
	spyGuesses,
	startClock,
	startSpyfall,
	stopClock,
	timeUp,
	type SpyfallGame
} from './spyfall.ts';
import { clockLeft } from './table.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

/** The first place, Cal (seat 2) the Spy, Alex (seat 0) asking first; 8 minutes. */
function game(): SpyfallGame {
	let g = startSpyfall({ players: PLAYERS, seconds: 480 }, sequence(0, 0.5, 0, 0, 0, 0));
	while (g.round.phase === 'deal') g = seen(g);
	return g;
}

describe('Spyfall', () => {
	it('deals everyone but the Spy the place and a role there', () => {
		const g = game();
		expect(g.round.spy).toBe(2);
		expect(cardOf(g, 2)).toEqual({ spy: true });
		const card = cardOf(g, 0);
		expect(card).toMatchObject({ spy: false, place: SPYFALL_PLACES[0].name });
		expect(SPYFALL_PLACES[0].roles).toContain(card.spy ? '' : card.role);
		expect(new Set(g.round.roles.filter(Boolean)).size).toBe(3);
		expect(g.round.phase).toBe('ask');
	});

	it('runs the clock only while started', () => {
		let g = startClock(game(), 1000);
		expect(clockLeft(g.round.clock, 61_000)).toBe(7 * 60_000);
		g = stopClock(g, 61_000);
		expect(clockLeft(g.round.clock, 999_999)).toBe(7 * 60_000);
	});

	it('passes the questions to whoever answered, who may not ask straight back', () => {
		// "Whoever answers asks next, but cannot ask the person who just asked them."
		let g = game();
		expect(canAsk(g)).toEqual([1, 2, 3]);
		g = answered(g, 1);
		expect(g.round.asking).toBe(1);
		expect(canAsk(g)).toEqual([2, 3]);
	});

	it('a carried accusation of the Spy scores 2 for the accuser and 1 for the others', () => {
		const g = accusationVote(accuse(game(), 0), 3, 2, true);
		expect(g.round).toMatchObject({ outcome: 'caught', phase: 'done', accuser: 3 });
		expect(g.points).toEqual([1, 1, 0, 2]);
	});

	it('a carried accusation of an innocent player scores the Spy 4', () => {
		expect(accusationVote(accuse(game(), 0), 3, 1, true).points).toEqual([0, 0, 4, 0]);
	});

	it('a failed accusation uses up the accuser’s one, and the questions go on', () => {
		const g = accusationVote(accuse(game(), 0), 3, 2, false);
		expect(g.round.phase).toBe('ask');
		expect(canAccuse(g)).toEqual([0, 1, 2]);
	});

	it('the Spy naming the place scores 4; a wrong place scores no one', () => {
		const g = spyGuesses(game(), 0);
		expect(guessPlace(g, SPYFALL_PLACES[0].name).points).toEqual([0, 0, 4, 0]);
		const missed = guessPlace(g, SPYFALL_PLACES[1].name);
		expect(missed.round.outcome).toBe('missed');
		expect(missed.points).toEqual([0, 0, 0, 0]);
	});

	it('once time is up each player in turn may accuse; if none carries, the Spy scores 2', () => {
		let g = timeUp(answered(game(), 1));
		expect(g.round).toMatchObject({ phase: 'final', finalTurn: 1 });
		g = finalAccusation(g, 2, false);
		expect(g.round.finalTurn).toBe(2);
		g = finalAccusation(finalAccusation(g, null, false), 0, false);
		expect(g.round.finalTurn).toBe(0);
		g = finalAccusation(g, 3, false);
		expect(g.round).toMatchObject({ outcome: 'escaped', phase: 'done' });
		expect(g.points).toEqual([0, 0, 2, 0]);
	});

	it('an accusation carried after time is up ends the round as before it', () => {
		const g = finalAccusation(timeUp(game()), 2, true);
		expect(g.round).toMatchObject({ outcome: 'caught', accuser: 0 });
	});

	it('takes 3 to 12 players, each with their own name', () => {
		expect(setupProblem({ players: ['A', 'B'], seconds: 480 })).toBe('players');
		const many = Array.from({ length: 13 }, (_, i) => `P${i}`);
		expect(setupProblem({ players: many, seconds: 480 })).toBe('players');
		expect(setupProblem({ players: PLAYERS, seconds: 480 })).toBeUndefined();
		// The clock is any length the host likes, but some length (Trevor, 2026-12-18).
		expect(setupProblem({ players: PLAYERS, seconds: 0 })).toBe('clock');
		expect(setupProblem({ players: PLAYERS, seconds: 45 })).toBeUndefined();
	});

	it('starts a new round at a new place, the points kept', () => {
		const done = accusationVote(accuse(game(), 0), 3, 2, true);
		const next = nextRound(done);
		expect(next.round.place).not.toBe(done.round.place);
		expect(next.points).toEqual(done.points);
	});

	it('reads back a saved game, and no game from another format', () => {
		const g = game();
		expect(readSpyfall(JSON.parse(JSON.stringify(g)))).toEqual(g);
		expect(readSpyfall({ ...g, format: 1 })).toBeUndefined();
	});
});

describe('Spyfall places', () => {
	it('each has a name and 7 different roles, one for each player but the Spy at 8', () => {
		for (const place of SPYFALL_PLACES) {
			expect(place.roles).toHaveLength(7);
			expect(new Set(place.roles).size).toBe(7);
		}
		expect(new Set(SPYFALL_PLACES.map((p) => p.name)).size).toBe(SPYFALL_PLACES.length);
	});
});
