/**
 * A whole Trouble Brewing game, night by night, through the engine (M42): the night order the
 * board walks, who wakes, what the info steps allow, which reminders come off on time, which
 * deaths happen, and how the game ends. Each character has its own tests; this finds what goes
 * wrong between them over a game (Trevor, 2026-11-03: "Whole-game run-throughs").
 *
 * Rules: Trouble Brewing and each character's page.
 */
import { describe, expect, it } from 'vitest';
import { toScript } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { gameEnds, starPass } from '#lib/core/rules/game-end/game-end.ts';
import { infoPicker, isAllowed } from '#lib/core/rules/night/info/picker.ts';
import { characterNominationPrompts } from '#lib/core/rules/day/nominations.ts';
import { nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import { savedBy } from '#lib/core/testing/saved-by.ts';
import { type NightStep } from '#lib/core/rules/night/night-order.ts';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import {
	boardNightSteps,
	stepHolders,
	stepWakes,
	tonight
} from '#lib/core/rules/night/board-steps.ts';

const data = testGameData();
const script = toScript(testGameScript('first-round'));

// Eight players round the table: 5 Townsfolk, 1 Outsider, 1 Minion, 1 Demon (TB's setup sheet).
const cast = [
	'barkeep',
	'pianoplayer',
	'outlaw',
	'cardreader',
	'apothecary',
	'deputy',
	'hiredhand',
	'telegraphoperator'
];

/** The steps that wake someone tonight, in order, as the board walks them. */
function wakes(s: Scenario, diedTonight: SeatId[] = []): string[] {
	const steps = boardNightSteps(s.game, s.characters, tonight(s.game), data);
	return steps
		.filter((step: NightStep) =>
			stepWakes(s.game, step, s.characters, { diedTonight: new Set(diedTonight) })
		)
		.map((step) => step.id);
}

function holders(s: Scenario, id: string): SeatId[] {
	const step = boardNightSteps(s.game, s.characters, tonight(s.game), data).find(
		(x) => x.id === id
	)!;
	return stepHolders(s.game, step, s.characters);
}

const labels = (s: Scenario, ref: string) =>
	s.game.seats[s.seat(ref)].reminders.map((r) => `${r.characterId}:${r.label}`);

describe('a Trouble Brewing game (M42)', () => {
	const setup = scenario(cast, { script }).reminder('deputy', 'cardreader', 'Red Herring');

	// ── Night 1 ──
	const night1 = setup.reminder('pianoplayer', 'apothecary', 'Poisoned');

	it('night 1 wakes the evil team, then the Apothecary and the first-night info, in order', () => {
		expect(wakes(setup)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'apothecary',
			'barkeep',
			'pianoplayer',
			'cardreader',
			'hiredhand',
			'dawn'
		]);
		expect(holders(setup, 'minioninfo')).toEqual([setup.seat('apothecary')]);
		expect(holders(setup, 'demoninfo')).toEqual([setup.seat('outlaw')]);
	});

	it('night 1: the poisoned Piano Player may be told anything, the Barkeep only the truth', () => {
		const pianoplayer = infoPicker(
			night1.game,
			night1.seat('pianoplayer'),
			'pianoplayer',
			night1.characters
		)!;
		expect(pianoplayer.anyAllowed).toBe(true);
		const sober = infoPicker(
			setup.game,
			setup.seat('pianoplayer'),
			'pianoplayer',
			setup.characters
		)!;
		// The Piano Player's neighbours are the Barkeep and the Outlaw.
		expect(sober.options.map((o) => o.number)).toEqual([1]);

		const washer = infoPicker(night1.game, night1.seat('barkeep'), 'barkeep', night1.characters)!;
		const deputy = night1.seat('deputy');
		expect(
			isAllowed(washer, { seats: [deputy, night1.seat('hiredhand')], characterId: 'deputy' })
		).toBe(true);
		expect(
			isAllowed(washer, {
				seats: [night1.seat('hiredhand'), night1.seat('apothecary')],
				characterId: 'deputy'
			})
		).toBe(false);
	});

	it('night 1: the Card Reader gets yes for the Outlaw and for the Red Herring, no otherwise', () => {
		const ft = infoPicker(night1.game, night1.seat('cardreader'), 'cardreader', night1.characters)!;
		const s = night1;
		expect(isAllowed(ft, { seats: [s.seat('outlaw'), s.seat('barkeep')], yes: true })).toBe(true);
		expect(isAllowed(ft, { seats: [s.seat('deputy'), s.seat('barkeep')], yes: true })).toBe(true);
		expect(isAllowed(ft, { seats: [s.seat('barkeep'), s.seat('pianoplayer')], yes: true })).toBe(
			false
		);
	});

	// ── Day 1: the Apothecary's token comes off at dusk; the Hired Hand is executed ──
	const day1 = night1.newDay();
	const dusk1 = day1.execute('hiredhand').dusk();

	it('day 1: Poisoned stays through the day and comes off at dusk', () => {
		expect(labels(day1, 'pianoplayer')).toContain('apothecary:Poisoned');
		expect(labels(dusk1, 'pianoplayer')).not.toContain('apothecary:Poisoned');
		expect(dusk1.game.seats[dusk1.seat('hiredhand')].dead).toBe(true);
		expect(gameEnds(dusk1.game, dusk1.characters)).toEqual([]);
	});

	// ── Night 2: the Apothecary poisons the Deputy, who protects the Piano Player; the Outlaw kills the
	// Telegraph Operator, who wakes to learn a character ──
	const night2 = dusk1
		.reminder('deputy', 'apothecary', 'Poisoned')
		.reminder('pianoplayer', 'deputy', 'Safe')
		.reminder('telegraphoperator', 'outlaw', 'Dead')
		.dies('telegraphoperator', 'demon');

	it('night 2 wakes the Apothecary, Deputy, Outlaw, the killed Telegraph Operator, then the info, in order', () => {
		expect(wakes(night2, [night2.seat('telegraphoperator')])).toEqual([
			'dusk',
			'apothecary',
			'deputy',
			'outlaw',
			'telegraphoperator',
			'pianoplayer',
			'cardreader',
			'dawn'
		]);
	});

	it('night 2: a sober Deputy saves the Piano Player from the Outlaw; a poisoned one does not', () => {
		const attacked = dusk1
			.reminder('pianoplayer', 'deputy', 'Safe')
			.reminder('pianoplayer', 'outlaw', 'Dead');
		expect(savedBy(attacked, 'outlaw', attacked.seat('pianoplayer'))).toMatchObject([
			{ kind: 'protected', source: { characterId: 'deputy' } }
		]);
		// Poisoned, the Deputy's Safe gives no reason the Piano Player lives: the kill goes ahead.
		const poisoned = attacked.reminder('deputy', 'apothecary', 'Poisoned');
		expect(savedBy(poisoned, 'outlaw', poisoned.seat('pianoplayer'))).toEqual([]);
	});

	// ── Day 2: Safe comes off at dawn; the Outlaw is executed and good wins ──
	const day2 = night2.newDay();

	it('day 2: the Deputy’s Safe comes off at dawn', () => {
		expect(labels(night2, 'pianoplayer')).toContain('deputy:Safe');
		expect(labels(day2, 'pianoplayer')).not.toContain('deputy:Safe');
	});

	it('day 2: executing the Outlaw with no Right Hand ends the game, good wins', () => {
		const end = day2.execute('outlaw');
		expect(gameEnds(end.game, end.characters)[0]).toMatchObject({ winner: 'good' });
	});
});

// A second table: registration (the Peeping Tom and the Loner), a Drunk, the Newlywed, the Coroner
// and the Outlaw passing its star to the Right Hand.
const cast2 = [
	'cardcounter',
	'privateeye',
	'bookkeeper',
	'coroner',
	'newlywed',
	'sheriff',
	'loner',
	'peepingtom',
	'righthand',
	'outlaw'
];

describe('a Trouble Brewing game with registration and a star pass (M42)', () => {
	// The Sheriff's player is the Drunk.
	const setup = scenario(cast2, { script }).drunk('sheriff');

	it('night 1: the Card Counter counts the evil pair, and one more if the Loner registers evil', () => {
		const cardcounter = infoPicker(
			setup.game,
			setup.seat('cardcounter'),
			'cardcounter',
			setup.characters
		)!;
		// The Peeping Tom, the Right Hand and the Outlaw sit together: 2 pairs; the Loner beside the Peeping Tom.
		expect(cardcounter.options.find((o) => !o.registered)?.number).toBe(2);
		expect(isAllowed(cardcounter, { seats: [], number: 2 })).toBe(true);
		expect(isAllowed(cardcounter, { seats: [], number: 3 })).toBe(true);
		expect(isAllowed(cardcounter, { seats: [], number: 0 })).toBe(false);
	});

	it('night 1: the Private Eye may be shown the Loner as a Minion, not a Townsfolk', () => {
		const inv = infoPicker(setup.game, setup.seat('privateeye'), 'privateeye', setup.characters)!;
		const s = setup;
		expect(
			isAllowed(inv, {
				seats: [s.seat('righthand'), s.seat('cardcounter')],
				characterId: 'righthand'
			})
		).toBe(true);
		expect(
			isAllowed(inv, { seats: [s.seat('loner'), s.seat('cardcounter')], characterId: 'apothecary' })
		).toBe(true);
		expect(
			isAllowed(inv, {
				seats: [s.seat('cardcounter'), s.seat('newlywed')],
				characterId: 'apothecary'
			})
		).toBe(false);
	});

	it('night 1: the Bookkeeper may be shown the Drunk, the Loner, or the Peeping Tom as an Outsider', () => {
		const lib = infoPicker(setup.game, setup.seat('bookkeeper'), 'bookkeeper', setup.characters)!;
		const s = setup;
		expect(
			isAllowed(lib, { seats: [s.seat('sheriff'), s.seat('cardcounter')], characterId: 'impostor' })
		).toBe(true);
		expect(
			isAllowed(lib, { seats: [s.seat('loner'), s.seat('cardcounter')], characterId: 'loner' })
		).toBe(true);
		expect(
			isAllowed(lib, {
				seats: [s.seat('peepingtom'), s.seat('cardcounter')],
				characterId: 'hiredhand'
			})
		).toBe(true);
		expect(
			isAllowed(lib, {
				seats: [s.seat('cardcounter'), s.seat('newlywed')],
				characterId: 'hiredhand'
			})
		).toBe(false);
	});

	it('night 1: the Drunk Sheriff and the Coroner do not wake', () => {
		const ids = wakes(setup);
		expect(ids).not.toContain('sheriff');
		expect(ids).not.toContain('coroner');
		expect(ids).toEqual(
			expect.arrayContaining(['peepingtom', 'cardcounter', 'privateeye', 'bookkeeper'])
		);
	});

	// ── Day 1: the Drunk nominates the Newlywed (nothing happens); then the Card Counter does, and dies ──
	const day1 = setup.newDay();

	it('day 1: the Newlywed executes the Card Counter, a Townsfolk, but not the Drunk', () => {
		const byDrunk = { nominator: day1.seat('sheriff'), nominee: day1.seat('newlywed') };
		expect(characterNominationPrompts(day1.game, byDrunk, day1.characters)).toEqual([]);
		const byChef = { nominator: day1.seat('cardcounter'), nominee: day1.seat('newlywed') };
		expect(characterNominationPrompts(day1.game, byChef, day1.characters)).toMatchObject([
			{ kind: 'execute-nominator', characterId: 'newlywed' }
		]);
	});

	const executed = day1.nominate('cardcounter', 'newlywed').execute('cardcounter');
	const night2 = executed.dusk();

	it('night 2: the Coroner wakes and is shown the Card Counter executed today', () => {
		expect(wakes(night2)).toContain('coroner');
		expect(
			nightAnswer(night2.game, night2.seat('coroner'), 'coroner', night2.characters)
		).toMatchObject({ kind: 'character', value: 'cardcounter' });
	});

	it('night 2: the Outlaw kills itself and the Right Hand is the one to catch the star', () => {
		const starred = night2.dies('outlaw', 'outlaw');
		expect(starPass(starred.game, starred.characters)).toMatchObject({
			characterId: 'outlaw',
			preferred: starred.seat('righthand'),
			preferredBy: 'righthand'
		});
		const caught = starred.becomes('righthand', 'outlaw');
		expect(gameEnds(caught.game, caught.characters)).toEqual([]);
		// Day 2: the new Outlaw is executed, and good wins.
		const day2 = caught.newDay().execute('righthand');
		expect(gameEnds(day2.game, day2.characters)[0]).toMatchObject({ winner: 'good' });
	});
});
