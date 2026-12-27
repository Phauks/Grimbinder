/**
 * A whole Bad Moon Rising game, night by night, through the engine (M42): who wakes each night
 * (only when their ability applies), the Rattlesnake's poison carried from one night to its kill the
 * next, the Jailer stopping the Demon waking, the Landlady's tokens coming off on time, the
 * Rodeo Clown's first death, and how the game ends. Each character has its own tests; this finds what
 * goes wrong between them over a game (Trevor, 2026-11-03: "Whole-game run-throughs").
 *
 * Rules: Bad Moon Rising and each character's page.
 */
import { describe, expect, it } from 'vitest';
import { toScript } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { nightKill } from '#lib/core/rules/night/night-kill.ts';
import { survivesFirstDeath } from '#lib/core/rules/abilities/first-death.ts';
import { type NightStep } from '#lib/core/rules/night/night-order.ts';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { boardNightSteps, stepWakes, tonight } from '#lib/core/rules/night/board-steps.ts';

const data = testGameData();
const script = toScript(testGameScript('bad-blood'));

const cast = [
	'godparent',
	'landlady',
	'rattlesnake',
	'jailer',
	'rodeoclown',
	'rumourmonger',
	'cattlerustler',
	'duellist',
	'nightporter'
];

function wakes(s: Scenario, diedTonight: SeatId[] = []): string[] {
	return boardNightSteps(s.game, s.characters, tonight(s.game), data)
		.filter((step: NightStep) =>
			stepWakes(s.game, step, s.characters, { diedTonight: new Set(diedTonight) })
		)
		.map((step) => step.id);
}

const labels = (s: Scenario, ref: string) =>
	s.game.seats[s.seat(ref)].reminders.map((r) => `${r.characterId}:${r.label}`);

describe('a Bad Moon Rising game (M42)', () => {
	const setup = scenario(cast, { script }).reminder('rodeoclown', 'godparent', 'Grandchild');

	it('night 1 wakes the first-night characters only', () => {
		const ids = wakes(setup);
		expect(ids).toEqual(
			expect.arrayContaining([
				'minioninfo',
				'demoninfo',
				'cattlerustler',
				'godparent',
				'rattlesnake'
			])
		);
		for (const later of ['landlady', 'jailer', 'rumourmonger']) expect(ids).not.toContain(later);
	});

	// Night 1: the Rattlesnake poisons the Rodeo Clown.
	const night1 = setup.reminder('rodeoclown', 'rattlesnake', 'Poisoned');

	// Day 1: the Duellist is executed, which marks them Died Today by itself (M70).
	const day1 = night1.newDay();
	const executed = day1.execute('duellist');
	const dusk1 = executed.dusk();

	it('day 1: the Rattlesnake’s poison stays on the Rodeo Clown past dusk', () => {
		expect(labels(dusk1, 'rodeoclown')).toContain('rattlesnake:Poisoned');
	});

	it('night 2: the Cattle Rustler wakes because an Outsider died today', () => {
		const ids = wakes(dusk1);
		expect(ids).toEqual(
			expect.arrayContaining(['cattlerustler', 'landlady', 'jailer', 'rumourmonger'])
		);
		expect(labels(dusk1, 'duellist')).toContain('cattlerustler:Died Today');
		// With the token taken off, the Outsider's death today still wakes the Cattle Rustler (warn,
		// never lock).
		const token = dusk1.game.seats[dusk1.seat('duellist')].reminders.find(
			(r) => r.label === 'Died Today'
		)!;
		const unmarked = dusk1.do({ type: 'RemoveReminder', reminderId: token.reminderId });
		expect(wakes(unmarked, [unmarked.seat('duellist')])).toContain('cattlerustler');
		expect(wakes(unmarked)).not.toContain('cattlerustler');
	});

	// Night 2: the Landlady protects the Rumour Monger and the Night Porter, making the Night Porter
	// drunk; the Jailer chooses the Rattlesnake.
	const night2 = dusk1
		.reminder('rumourmonger', 'landlady', 'Safe')
		.reminder('nightporter', 'landlady', 'Safe')
		.reminder('nightporter', 'landlady', 'Drunk')
		.reminder('rattlesnake', 'jailer', 'Chosen');

	it('night 2: the Jailer stops the Rattlesnake choosing, but last night’s poisoned Rodeo Clown still dies', () => {
		expect(
			nightKill(night2.game, night2.seat('rattlesnake'), 'rattlesnake', night2.characters)
		).toEqual({
			max: 0,
			delayed: [night2.seat('rodeoclown')]
		});
		// The Rodeo Clown is poisoned, so their first death is not saved.
		expect(
			survivesFirstDeath(night2.game, night2.seat('rodeoclown'), 'demon', night2.characters)
		).toBeUndefined();
	});

	const killed = night2.dies('rodeoclown', 'rattlesnake');
	const day2 = killed.newDay();
	const dusk2 = day2.dusk();

	it('day 2: the Landlady’s Safe comes off at dawn, its Drunk at dusk', () => {
		expect(labels(day2, 'rumourmonger')).not.toContain('landlady:Safe');
		expect(labels(day2, 'nightporter')).not.toContain('landlady:Safe');
		expect(labels(day2, 'nightporter')).toContain('landlady:Drunk');
		expect(labels(dusk2, 'nightporter')).not.toContain('landlady:Drunk');
	});

	it('night 3: the Cattle Rustler does not wake, as no Outsider died today', () => {
		// The Rodeo Clown died last night, not today, and Died Today came off at dawn.
		expect(labels(day2, 'duellist')).not.toContain('cattlerustler:Died Today');
		expect(wakes(dusk2)).not.toContain('cattlerustler');
	});

	it('day 3: executing the Rattlesnake ends the game, good wins', () => {
		const end = dusk2.newDay().execute('rattlesnake');
		expect(gameEnds(end.game, end.characters)[0]).toMatchObject({ winner: 'good' });
	});
});
