import { describe, expect, it } from 'vitest';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { DEMO_SEATS, demoGameSteps, demoScript } from '#lib/core/demo/demo-game.ts';
import { createGame, dispatch, systemContext } from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import type { GameFile } from '#lib/core/modes/index.ts';
import { cleanPicks, MAX_PICKS } from '#lib/core/protocol/rulings/rulings-protocol.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { ANSWER_KINDS, canAsk, picksFor, type AnswerKind } from './answer-kinds.ts';

const data = testGameData();
const script = demoScript(lastOrders as unknown as GameFile, data);
const characters = characterLookup(data, script);

/** The demo game on day 2: eight named players, one of them an Impostor who thinks otherwise. */
function demoGame() {
	const ctx = systemContext(characters);
	const created = createGame({ type: 'CreateGame', script, playerCount: DEMO_SEATS.length }, ctx);
	if (!created.ok) throw new Error(created.error.message);
	let session = created.session;
	for (const step of demoGameSteps(session.game.seating, 'day2')) {
		const result = dispatch(session, typeof step === 'function' ? step(session.game) : step, ctx);
		if (!result.ok) throw new Error(result.error.message);
		session = result.session;
	}
	return session.game;
}
const game = demoGame();
const picks = (kind: AnswerKind, { own = [] as string[], withBoard = false } = {}) =>
	picksFor(kind, { game, characters }, { own, withBoard });

describe('the answers a question goes with', () => {
	it('are yes and no, or none for text', () => {
		expect(picks('yes-no')).toEqual(['Yes', 'No']);
		expect(picks('text')).toEqual([]);
	});

	it('are numbers up to ten, or to how many players there are', () => {
		expect(picks('number')).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
		const many = { ...game, seating: Array.from({ length: 15 }, () => game.seating[0]) };
		const most = picksFor('number', { game: many, characters }, { own: [], withBoard: false });
		expect(most.at(-1)).toBe('15');
	});

	it('are seats by number, with who really sits there only when the board goes too', () => {
		expect(picks('player')).toEqual(DEMO_SEATS.map((_, i) => `Seat ${i + 1}`));
		const seats = picks('player', { withBoard: true });
		expect(seats[0]).toBe('Seat 1, Barkeep');
		expect(seats[3]).toBe('Seat 4, Impostor');
		for (const { name } of DEMO_SEATS) expect(seats.join()).not.toContain(name);
	});

	it('are the script’s characters, whoever is in play', () => {
		const names = picks('character');
		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
		expect(names).toContain('Barkeep');
		expect(names.length).toBeGreaterThan(DEMO_SEATS.length);
	});

	it('are the Storyteller’s own for a list', () => {
		expect(picks('list', { own: ['Both die', 'Nobody dies'] })).toEqual([
			'Both die',
			'Nobody dies'
		]);
	});

	it('are ones the server takes, whatever the kind', () => {
		for (const { kind } of ANSWER_KINDS) {
			const own = ['Both die', 'Nobody dies'];
			expect(cleanPicks(picks(kind, { own })), kind).toEqual(picks(kind, { own }));
		}
	});
});

it('needs two answers to choose between, and a script that isn’t too big', () => {
	expect(canAsk(['Seat 1'])).toBe(false);
	expect(canAsk(['Seat 1', 'Seat 2'])).toBe(true);
	expect(canAsk(Array.from({ length: MAX_PICKS + 1 }, String))).toBe(false);
});
