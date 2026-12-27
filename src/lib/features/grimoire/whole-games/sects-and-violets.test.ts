/**
 * A whole Sects and Violets game, night by night, through the engine (M42): who wakes each
 * night, the Liar Cattle Baron turning every Townsfolk's information false, the Hedge Hexer's curse, the
 * Heartbreaker and the Retired Ranger waking only on the night they die, the Tipster on the night after the
 * first day, the Rattlesnake Handler swapping with the Demon, and how the game ends. Each character
 * has its own tests; this finds what goes wrong between them over a game (Trevor, 2026-11-03:
 * "Whole-game run-throughs").
 *
 * Rules: Sects %26 Violets and each character's page.
 */
import { describe, expect, it } from 'vitest';
import { toScript } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { characterNominationPrompts } from '#lib/core/rules/day/nominations.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { infoPicker, isAllowed } from '#lib/core/rules/night/info/picker.ts';
import { type NightStep } from '#lib/core/rules/night/night-order.ts';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { boardNightSteps, stepWakes, tonight } from '#lib/core/rules/night/board-steps.ts';

const data = testGameData();
const script = toScript(testGameScript('loose-talk'));

// Ten players: 6 Townsfolk, 1 Outsider, 2 Minions, 1 Demon (the Liar Cattle Baron).
const cast = [
	'surveyor',
	'hypnotist',
	'rattlesnakehandler',
	'tipster',
	'retiredranger',
	'pollwatcher',
	'heartbreaker',
	'hexer',
	'stagemanager',
	'liarking'
];

function wakes(s: Scenario, diedTonight: SeatId[] = []): string[] {
	return boardNightSteps(s.game, s.characters, tonight(s.game), data)
		.filter((step: NightStep) =>
			stepWakes(s.game, step, s.characters, { diedTonight: new Set(diedTonight) })
		)
		.map((step) => step.id);
}

describe('a Sects and Violets game (M42)', () => {
	const setup = scenario(cast, { script });

	it('night 1 wakes the evil team, the Rattlesnake Handler, the Minions, then the first-night info', () => {
		expect(wakes(setup)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'rattlesnakehandler',
			'hexer',
			'stagemanager',
			'surveyor',
			'hypnotist',
			'dawn'
		]);
	});

	it('night 1: with the Liar Cattle Baron alive, the Surveyor is told a false number', () => {
		const clock = infoPicker(setup.game, setup.seat('surveyor'), 'surveyor', setup.characters)!;
		// The Stage Manager sits next to the Liar Cattle Baron: the true distance is 1.
		expect(isAllowed(clock, { seats: [], number: 1 })).toBe(false);
		expect(isAllowed(clock, { seats: [], number: 2 })).toBe(true);
	});

	it('night 1: the Hypnotist is not shown the true character', () => {
		const hypnotist = infoPicker(
			setup.game,
			setup.seat('hypnotist'),
			'hypnotist',
			setup.characters
		)!;
		const surveyor = setup.seat('surveyor');
		expect(isAllowed(hypnotist, { seats: [surveyor], characterId: 'surveyor' })).toBe(false);
		expect(isAllowed(hypnotist, { seats: [surveyor], characterId: 'hexer' })).toBe(true);
	});

	// Night 1: the Hedge Hexer curses the Tipster.
	const day1 = setup.reminder('tipster', 'hexer', 'Cursed').newDay();

	it('day 1: the cursed Tipster nominates and dies', () => {
		const nomination = { nominator: day1.seat('tipster'), nominee: day1.seat('retiredranger') };
		expect(characterNominationPrompts(day1.game, nomination, day1.characters)).toMatchObject([
			{ kind: 'kills-nominator', characterId: 'hexer', nominator: day1.seat('tipster') }
		]);
		const byOther = { nominator: day1.seat('retiredranger'), nominee: day1.seat('tipster') };
		expect(characterNominationPrompts(day1.game, byOther, day1.characters)).toEqual([]);
	});

	it('day 1: a day with no execution ends the game at dusk, evil wins', () => {
		const quiet = day1.dusk();
		expect(gameEnds(quiet.game, quiet.characters, { dayEnded: true })[0]).toMatchObject({
			rule: 'day-without-execution',
			winner: 'evil'
		});
	});

	// Day 1: the Tipster dies to the curse; the Heartbreaker is executed.
	const dusk1 = day1
		.nominate('tipster', 'retiredranger')
		.dies('tipster', 'hexer')
		.nominate('retiredranger', 'heartbreaker')
		.execute('heartbreaker')
		.dusk();
	const diedToday = [dusk1.seat('tipster'), dusk1.seat('heartbreaker')];

	it('day 1: an execution keeps the game going', () => {
		expect(gameEnds(dusk1.game, dusk1.characters, { dayEnded: true })).toEqual([]);
	});

	it('night 2: the Heartbreaker’s step comes the night it died; the dead Tipster and the living Retired Ranger sleep', () => {
		const ids = wakes(dusk1, diedToday);
		expect(ids).toContain('heartbreaker');
		expect(ids).not.toContain('tipster');
		expect(ids).not.toContain('retiredranger');
		expect(ids).toEqual(expect.arrayContaining(['liarking', 'hexer', 'stagemanager', 'hypnotist']));
	});

	it('night 2: the Tipster would wake on the night after the first day, if alive', () => {
		const alive = setup
			.newDay()
			.nominate('retiredranger', 'heartbreaker')
			.execute('heartbreaker')
			.dusk();
		expect(wakes(alive, [alive.seat('heartbreaker')])).toContain('tipster');
		expect(wakes(alive.newDay().execute('hypnotist').dusk())).not.toContain('tipster');
	});

	// Night 2: the Liar Cattle Baron kills the Retired Ranger.
	const night2 = dusk1
		.reminder('retiredranger', 'liarking', 'Dead')
		.dies('retiredranger', 'liarking');

	it('night 2: the Retired Ranger killed by the Liar Cattle Baron wakes and learns two players, neither the Demon', () => {
		expect(wakes(night2, [...diedToday, night2.seat('retiredranger')])).toContain('retiredranger');
		const retiredranger = infoPicker(
			night2.game,
			night2.seat('retiredranger'),
			'retiredranger',
			night2.characters
		)!;
		const s = night2;
		expect(isAllowed(retiredranger, { seats: [s.seat('liarking'), s.seat('hypnotist')] })).toBe(
			false
		);
		expect(isAllowed(retiredranger, { seats: [s.seat('surveyor'), s.seat('hypnotist')] })).toBe(
			true
		);
	});

	it('night 2: a Retired Ranger killed by a Minion does not wake', () => {
		const byWitch = dusk1.dies('retiredranger', 'hexer');
		expect(wakes(byWitch, [...diedToday, byWitch.seat('retiredranger')])).not.toContain(
			'retiredranger'
		);
	});

	// Day 2: the Stage Manager is executed. Night 3: the Rattlesnake Handler chooses the Liar Cattle Baron and the two
	// swap, the old Liar Cattle Baron now a poisoned good Rattlesnake Handler.
	const charmed = night2
		.newDay()
		.nominate('hypnotist', 'stagemanager')
		.execute('stagemanager')
		.dusk()
		.becomes('rattlesnakehandler', 'liarking', 'evil')
		.becomes('liarking', 'rattlesnakehandler', 'good')
		.reminder('liarking', 'rattlesnakehandler', 'Poisoned');

	it('night 3: the Rattlesnake Handler becomes the evil Demon, and the game goes on', () => {
		expect(gameEnds(charmed.game, charmed.characters)).toEqual([]);
		expect(wakes(charmed)).toContain('liarking');
	});

	it('day 3: executing the new Liar Cattle Baron ends the game, good wins', () => {
		const end = charmed
			.newDay()
			.nominate('surveyor', 'rattlesnakehandler')
			.execute('rattlesnakehandler');
		expect(gameEnds(end.game, end.characters)[0]).toMatchObject({ winner: 'good' });
	});
});
