/**
 * A player bound to the player carrying their token (M15h): they cannot die, by any cause,
 * while that player lives (`protects.whileCarrierAlive`), and they die with them
 * (`gameEnd.aliveWhileDead.whileCarrierAlive`), while sober. The Blood Brother and its host, marked
 * with its Poisoned, are the official pair.
 */
import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { protection } from './protection.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';

// Seating: Ana Hotelier, Ben Gunfighter, Cat Distiller, Dan Card Counter, Eve Blood Brother. Ana is the host.
const hosted = () =>
	scenario(['hotelier', 'gunfighter', 'distiller', 'cardcounter', 'bloodbrother']).reminder(
		'hotelier',
		'bloodbrother',
		'Poisoned'
	);
const drunk = () => hosted().reminder('bloodbrother', 'distiller', 'Drunk');

describe('protects whileCarrierAlive', () => {
	it('stops every death of the Blood Brother while its host lives', () => {
		const s = hosted();
		for (const by of ['demon', 'other', 'execution', 'day'] as const)
			expect(protection(s.game, s.seat('bloodbrother'), s.characters, by)).toMatchObject({
				characterId: 'bloodbrother'
			});
	});

	it('an executed Blood Brother whose host lives does not die', () => {
		const s = hosted().execute('bloodbrother');
		expect(s.game.seats[s.seat('bloodbrother')].dead).toBeFalsy();
		expect(gameEnds(s.game, s.characters)).toEqual([]);
	});

	it('protects nobody once the host is dead, or before there is one', () => {
		const dead = hosted().dies('hotelier');
		expect(
			protection(dead.game, dead.seat('bloodbrother'), dead.characters, 'demon')
		).toBeUndefined();
		const none = scenario(['hotelier', 'gunfighter', 'distiller', 'cardcounter', 'bloodbrother']);
		expect(
			protection(none.game, none.seat('bloodbrother'), none.characters, 'demon')
		).toBeUndefined();
	});

	it('stops nothing while the Blood Brother is drunk', () => {
		const s = drunk();
		expect(protection(s.game, s.seat('bloodbrother'), s.characters, 'execution')).toBeUndefined();
	});
});

describe('dies with the host (gameEnd.aliveWhileDead.whileCarrierAlive)', () => {
	it('the host dying ends the game for good, though the Blood Brother is not marked dead', () => {
		const s = hosted().execute('hotelier');
		expect(gameEnds(s.game, s.characters)).toMatchObject([
			{ rule: 'demon-dead', winner: 'good', seats: [s.seat('bloodbrother')] }
		]);
	});

	it('a drunk Blood Brother lives on past its host, and its execution then ends the game', () => {
		const s = drunk().dies('hotelier');
		expect(gameEnds(s.game, s.characters)).toEqual([]);
		const executed = s.execute('bloodbrother');
		expect(executed.game.seats[executed.seat('bloodbrother')].dead).toBe(true);
		expect(gameEnds(executed.game, executed.characters)).toMatchObject([
			{ rule: 'demon-dead', winner: 'good' }
		]);
	});
});
