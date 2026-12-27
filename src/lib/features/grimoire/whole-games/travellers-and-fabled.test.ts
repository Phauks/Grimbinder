/**
 * Whole Trouble Brewing games with Travellers and with Fabled, night by night, through the
 * engine (M76): an exile is not an execution, Travellers don't count for "two alive", and a
 * Fabled changes the night only once it is in play. Each character has its own tests; this finds
 * what goes wrong between them over a game (Trevor, 2026-11-09: "More whole-game run-throughs").
 *
 * Rules: Glossary and each character's page.
 */
import { describe, expect, it } from 'vitest';
import { toScript } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { infoPicker } from '#lib/core/rules/night/info/picker.ts';
import { noAttackState } from '#lib/core/rules/night/demon-attack.ts';
import { type NightStep } from '#lib/core/rules/night/night-order.ts';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { boardNightSteps, stepWakes, tonight } from '#lib/core/rules/night/board-steps.ts';

const data = testGameData();
const tb = toScript(testGameScript('first-round'));
const withCharacters = (ids: string[]) => ({
	...tb,
	entries: [...tb.entries, ...ids.map((id) => ({ kind: 'official' as const, id }))]
});

function wakes(s: Scenario, diedTonight: SeatId[] = []): string[] {
	return boardNightSteps(s.game, s.characters, tonight(s.game), data)
		.filter((step: NightStep) =>
			stepWakes(s.game, step, s.characters, { diedTonight: new Set(diedTonight) })
		)
		.map((step) => step.id);
}

const winners = (s: Scenario) =>
	gameEnds(s.game, s.characters, { dayEnded: true }).map((e) => `${e.winner}:${e.rule}`);

describe('a Trouble Brewing game with Travellers (M76)', () => {
	const travellers = ['fallguy', 'electionofficial', 'votesnatcher', 'fossilhunter', 'quickdraw'];
	const cast = [
		'folkhero',
		'saloonowner',
		'pianoplayer',
		'outlaw',
		'apothecary',
		'deputy',
		...travellers
	];
	const setup = scenario(cast, { script: withCharacters(travellers) });

	it('night 1: six players and five Travellers get no Minion or Demon info', () => {
		const ids = wakes(setup);
		expect(ids).toEqual(
			expect.arrayContaining(['electionofficial', 'votesnatcher', 'apothecary', 'pianoplayer'])
		);
		expect(ids).not.toContain('minioninfo');
		expect(ids).not.toContain('demoninfo');
	});

	const day1 = setup.newDay();

	it('day 1: exiling the Folk Hero is not an execution, so good does not lose', () => {
		const exiled = day1.do((s) => ({ type: 'Exile', seatId: s.seat('folkhero') }));
		expect(winners(exiled)).toEqual([]);
		expect(winners(day1.execute('folkhero'))).toEqual(['evil:executed-loses']);
	});

	it('day 1: exiling a Traveller kills them and ends nothing', () => {
		const exiled = day1.do((s) => ({ type: 'Exile', seatId: s.seat('fallguy') }));
		expect(exiled.game.seats[exiled.seat('fallguy')].dead).toBe(true);
		expect(winners(exiled)).toEqual([]);
	});

	it('later: with only the Saloon Owner and the Outlaw alive besides Travellers, evil wins', () => {
		const few = day1
			.dies('folkhero', 'outlaw')
			.dies('pianoplayer', 'outlaw')
			.dies('deputy', 'outlaw')
			.dies('apothecary', 'outlaw');
		expect(winners(few)).toContain('evil:two-alive');
	});
});

describe('a Trouble Brewing game with Fabled (M76)', () => {
	const cast = ['barkeep', 'pianoplayer', 'outlaw', 'apothecary', 'deputy'];
	const plain = scenario(cast, { script: tb });

	it('night 1: five players get no Minion or Demon info without the Holding Fire', () => {
		expect(wakes(plain)).not.toContain('minioninfo');
	});

	const toy = plain.rule('holdingfire').reminder('outlaw', 'holdingfire', 'Final Night: No Attack');

	it('night 1: with the Holding Fire, evil learns each other at five players', () => {
		// Wiki (Holding Fire): "On the first night, resolve the \"Minion info\" and \"Demon info” steps on the night sheet even though there are fewer than seven players."
		expect(wakes(toy)).toEqual(expect.arrayContaining(['holdingfire', 'minioninfo', 'demoninfo']));
	});

	it('the final night: a Demon yet to skip an attack is warned not to wake', () => {
		const early = toy.newDay().dusk();
		expect(noAttackState(early.game, early.seat('outlaw'), early.characters)).toMatchObject({
			finalNight: false
		});
		const late = early.dies('barkeep', 'outlaw').newDay().execute('pianoplayer').dusk();
		expect(noAttackState(late.game, late.seat('outlaw'), late.characters)).toMatchObject({
			finalNight: true
		});
	});

	it('with the Crossed Wire in play, a good player’s information may be false', () => {
		const crossedwire = plain.rule('crossedwire');
		const sober = infoPicker(
			plain.game,
			plain.seat('pianoplayer'),
			'pianoplayer',
			plain.characters
		)!;
		const fibbed = infoPicker(
			crossedwire.game,
			crossedwire.seat('pianoplayer'),
			'pianoplayer',
			crossedwire.characters
		)!;
		expect(sober.anyAllowed).toBe(false);
		expect(fibbed.anyAllowed).toBe(true);
	});
});
