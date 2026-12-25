/**
 * Whole games with Experimental characters, night by night, through the engine (M76): who wakes
 * each night, what the info steps allow, the Blood Brother living through its own execution while its
 * host lives, and the Mayor's Daughter stopping one night's kill. Each character has its own tests; this
 * finds what goes wrong between them over a game (Trevor, 2026-11-09: "More whole-game
 * run-throughs").
 *
 * Rules: each character's page on https://wiki.bloodontheclocktower.com.
 */
import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { infoPicker, isAllowed } from '#lib/core/rules/night/info/picker.ts';
import { nightKill } from '#lib/core/rules/night/night-kill.ts';
import { type NightStep } from '#lib/core/rules/night/night-order.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { boardNightSteps, stepWakes, tonight } from '#lib/core/rules/night/board-steps.ts';

const data = testGameData();

function wakes(s: Scenario, diedTonight: SeatId[] = []): string[] {
	return boardNightSteps(s.game, s.characters, tonight(s.game), data)
		.filter((step: NightStep) =>
			stepWakes(s.game, step, s.characters, { diedTonight: new Set(diedTonight) })
		)
		.map((step) => step.id);
}

const labels = (s: Scenario, ref: string) =>
	s.game.seats[s.seat(ref)].reminders.map((r) => `${r.characterId}:${r.label}`);

describe('an Experimental game with the Blood Brother (M76)', () => {
	const cast = [
		'hotelier',
		'clearconscience',
		'ponyexpressrider',
		'runawayheiress',
		'tumbleweed',
		'ghostrider',
		'blacklace',
		'fingerpointer',
		'bloodbrother'
	];
	const setup = scenario(cast);

	it('night 1 wakes the Blood Brother, the Black Lace and the first-night info, not the Ghost Rider', () => {
		const ids = wakes(setup);
		expect(ids).toEqual(
			expect.arrayContaining([
				'bloodbrother',
				'blacklace',
				'fingerpointer',
				'ponyexpressrider',
				'clearconscience',
				'hotelier'
			])
		);
		expect(ids.indexOf('bloodbrother')).toBeLessThan(ids.indexOf('hotelier'));
		expect(ids).not.toContain('ghostrider');
	});

	it('night 1: the Clear Conscience learns two players who are not the Demon', () => {
		const clearconscience = infoPicker(
			setup.game,
			setup.seat('clearconscience'),
			'clearconscience',
			setup.characters
		)!;
		const s = setup;
		expect(
			isAllowed(clearconscience, { seats: [s.seat('hotelier'), s.seat('runawayheiress')] })
		).toBe(true);
		expect(
			isAllowed(clearconscience, { seats: [s.seat('hotelier'), s.seat('bloodbrother')] })
		).toBe(false);
	});

	// Night 1: the Blood Brother poisons the Clear Conscience, its host.
	const day1 = setup.reminder('clearconscience', 'bloodbrother', 'Poisoned').newDay();

	it('day 1: the Blood Brother survives its execution while its host lives', () => {
		const executed = day1.execute('bloodbrother');
		expect(executed.game.seats[executed.seat('bloodbrother')].dead).toBe(false);
		expect(gameEnds(executed.game, executed.characters)).toEqual([]);
	});

	it('day 1: executing the host kills the Blood Brother, and good wins', () => {
		const executed = day1.execute('clearconscience');
		expect(gameEnds(executed.game, executed.characters)[0]).toMatchObject({ winner: 'good' });
	});

	// Day 1: the Ghost Rider is executed.
	const night2 = day1.execute('ghostrider').dusk();

	it('night 2: the Blood Brother kills; first-night characters and the executed Ghost Rider sleep', () => {
		const ids = wakes(night2, [night2.seat('ghostrider')]);
		expect(ids).toEqual(
			expect.arrayContaining(['bloodbrother', 'fingerpointer', 'ponyexpressrider', 'tumbleweed'])
		);
		for (const once of ['blacklace', 'clearconscience', 'hotelier', 'ghostrider'])
			expect(ids).not.toContain(once);
		expect(
			nightKill(night2.game, night2.seat('bloodbrother'), 'bloodbrother', night2.characters)
		).toEqual({
			max: 1,
			delayed: []
		});
	});
});

describe("an Experimental game with the Mayor's Daughter (M76)", () => {
	const cast = [
		'mayorsdaughter',
		'weathervane',
		'oldfriend',
		'tentrevivalist',
		'blindloyalty',
		'mountainman',
		'badbatch',
		'wishseller',
		'wantedposter'
	];
	const setup = scenario(cast);

	it('night 1: the Weathervane learns the closest evil player is anticlockwise', () => {
		// The Wanted Poster sits two seats anticlockwise; the Bad Batch five seats clockwise.
		const weathervane = infoPicker(
			setup.game,
			setup.seat('weathervane'),
			'weathervane',
			setup.characters
		)!;
		expect(weathervane.options).toHaveLength(1);
		expect(isAllowed(weathervane, { seats: [], yes: false })).toBe(true);
		expect(isAllowed(weathervane, { seats: [], yes: true })).toBe(false);
	});

	// Day 1: the Mayor's Daughter nominates the Mountain Man, who is executed; the Demon is marked.
	const night2 = setup
		.newDay()
		.nominate('mayorsdaughter', 'mountainman')
		.execute('mountainman')
		.dusk()
		.reminder('wantedposter', 'mayorsdaughter', "Doesn't Kill");

	it('night 2: the Demon kills no one', () => {
		expect(wakes(night2)).toContain('wantedposter');
		expect(
			nightKill(night2.game, night2.seat('wantedposter'), 'wantedposter', night2.characters)
		).toEqual({
			max: 0,
			delayed: []
		});
	});

	it('night 3: the Demon kills again, as Doesn’t Kill came off at dawn', () => {
		const day2 = night2.newDay();
		expect(labels(day2, 'wantedposter')).not.toContain("mayorsdaughter:Doesn't Kill");
		const night3 = day2.dusk();
		expect(
			nightKill(night3.game, night3.seat('wantedposter'), 'wantedposter', night3.characters)
		).toEqual({
			max: 1,
			delayed: []
		});
	});
});
