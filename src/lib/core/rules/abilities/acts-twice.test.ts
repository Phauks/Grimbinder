/**
 * Acting twice (M15c, the `actsTwice` part): Coffee Wagon,
 * Summary and How to Run. A player marked to act twice wakes again for each of their night
 * steps, may use a day ability one more time (twice if not yet used, once more if already
 * spent) until dusk, and last night's token does nothing before tonight's is placed.
 */
import { describe, expect, it } from 'vitest';
import { Issues } from '#lib/core/data/validate.ts';
import { actsTwice as actsTwicePart } from '#lib/core/data/parts/acts-twice.ts';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import type { EngineWarning } from '#lib/core/engine/index.ts';
import { testGameData, testGameCharacters } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { actsTwice, actsTwiceSource, dayUsesAllowed, withActsTwiceSteps } from './acts-twice.ts';
import { nightStepAlerts } from '#lib/core/rules/night/night-alerts.ts';
import { withNightInfo } from '#lib/core/rules/night/info/steps.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import { type Night } from '#lib/core/model/overrides.ts';
import { wakeConditionMet } from '#lib/core/rules/night/wakes-when.ts';

const data = testGameData();

/** Tonight's steps for a scenario, as the board builds them, with the second wakes added. */
function steps(s: Scenario, night: Night = 'other') {
	const inPlay = s.game.seating.map((seat) => data.byId.get(s.game.seats[seat].characterId!)!);
	const order = nightOrder({ night, sheet: data.nightSheet, inPlay, players: inPlay.length });
	return withActsTwiceSteps(withNightInfo(order.steps, s.game, s.characters), s.game, s.characters);
}

const ids = (s: Scenario, night?: Night) => steps(s, night).map((step) => step.id);
const warnings = (s: Scenario): string[] =>
	((s.session as { warnings?: EngineWarning[] }).warnings ?? []).map((w) => w.code);

describe('actsTwice part', () => {
	it('is read from the rules block, naming one of the character’s own reminders', () => {
		expect(rulesOf('coffeewagon', testGameCharacters())?.actsTwice).toEqual({
			token: 'Acts Twice'
		});
		const issues = new Issues();
		const block = { actsTwice: { token: 'Nope' } };
		expect(actsTwicePart.read(block, 'actsTwice', 'rules', issues, ['Acts Twice'])).toBeUndefined();
		expect(issues.list).toEqual(['rules.actsTwice.token: not one of this character’s reminders']);
	});

	it('needs a token', () => {
		const issues = new Issues();
		expect(actsTwicePart.read({ actsTwice: {} }, 'actsTwice', 'rules', issues, [])).toBeUndefined();
		expect(issues.list).toEqual(['rules.actsTwice.token: missing']);
	});
});

describe('actsTwiceSource', () => {
	it('names the token and its character, working while that ability works', () => {
		const s = scenario(['coffeewagon', 'hexer', 'outlaw', 'cardcounter', 'apothecary']).reminder(
			'hexer',
			'coffeewagon',
			'Acts Twice'
		);
		expect(actsTwiceSource(s.game, s.seat('hexer'), s.characters)).toMatchObject({
			characterId: 'coffeewagon',
			seatId: s.seat('coffeewagon'),
			works: true
		});
		expect(actsTwice(s.game, s.seat('cardcounter'), s.characters)).toBe(false);
		const poisoned = s.poisoned('coffeewagon');
		expect(actsTwiceSource(poisoned.game, poisoned.seat('hexer'), s.characters)?.works).toBe(false);
		expect(actsTwice(poisoned.game, poisoned.seat('hexer'), s.characters)).toBe(false);
	});

	it('ignores the Coffee Wagon’s other tokens', () => {
		const s = scenario(['coffeewagon', 'hexer', 'outlaw']).reminder(
			'hexer',
			'coffeewagon',
			'Sober & Healthy'
		);
		expect(actsTwiceSource(s.game, s.seat('hexer'), s.characters)).toBeUndefined();
	});
});

describe('withActsTwiceSteps', () => {
	it('wakes the player again straight after their step, for that seat alone', () => {
		const s = scenario(['coffeewagon', 'hexer', 'outlaw', 'cardcounter', 'pianoplayer']).reminder(
			'hexer',
			'coffeewagon',
			'Acts Twice'
		);
		const all = steps(s);
		const at = all.findIndex((step) => step.id === 'hexer');
		expect(all[at + 1]).toMatchObject({
			id: `hexer:again:${s.seat('hexer')}`,
			character: { id: 'hexer' },
			again: { seatId: s.seat('hexer'), characterId: 'coffeewagon' }
		});
		expect(all.filter((step) => step.character?.id === 'hexer')).toHaveLength(2);
		// Nobody else wakes twice.
		expect(all.filter((step) => step.again)).toHaveLength(1);
	});

	it('gives information again on the second wake', () => {
		const s = scenario(['coffeewagon', 'pianoplayer', 'outlaw', 'cardcounter', 'hexer']).reminder(
			'pianoplayer',
			'coffeewagon',
			'Acts Twice'
		);
		const all = steps(s);
		const first = all.find((step) => step.id === 'pianoplayer')!;
		const again = all.find((step) => step.again?.seatId === s.seat('pianoplayer'))!;
		expect(again.info).toEqual(first.info);
	});

	it('changes nothing without the token, or while the Coffee Wagon is poisoned', () => {
		const s = scenario(['coffeewagon', 'hexer', 'outlaw', 'cardcounter', 'apothecary']);
		expect(ids(s)).not.toContain(`hexer:again:${s.seat('hexer')}`);
		const poisoned = s.reminder('hexer', 'coffeewagon', 'Acts Twice').poisoned('coffeewagon');
		expect(steps(poisoned).some((step) => step.again)).toBe(false);
	});

	it('does not double a step before the Coffee Wagon’s tonight: that is last night’s token', () => {
		// The Night Owl wakes before the Coffee Wagon on other nights (TPI's night sheet).
		const s = scenario(['coffeewagon', 'nightowl', 'outlaw', 'cardcounter']).reminder(
			'nightowl',
			'coffeewagon',
			'Acts Twice'
		);
		expect(steps(s).some((step) => step.again)).toBe(false);
	});

	it('doubles a step when the token’s character has no step tonight', () => {
		// The Coffee Wagon exiled and gone from the night: the Storyteller judges the token left on.
		const s = scenario(['hexer', 'outlaw', 'cardcounter']).reminder(
			'hexer',
			'coffeewagon',
			'Acts Twice'
		);
		expect(ids(s)).toContain(`hexer:again:${s.seat('hexer')}`);
	});

	it('works on the first night too', () => {
		const s = scenario(['coffeewagon', 'apothecary', 'outlaw', 'cardcounter']).reminder(
			'apothecary',
			'coffeewagon',
			'Acts Twice'
		);
		expect(ids(s, 'first')).toContain(`apothecary:again:${s.seat('apothecary')}`);
	});
});

describe('every character that wakes', () => {
	// Trevor (2026-12-17): "acting twice needs to work for all characters". Each official
	// character with its own step on a night wakes a second time when marked to act twice.
	const all = [...testGameCharacters().values()].filter(
		(c) => c.edition && c.type !== 'fabled' && c.type !== 'loric' && c.id !== 'coffeewagon'
	);
	const cases = (['first', 'other'] as const).flatMap((night) =>
		all.flatMap((c) => {
			const s = scenario([
				c.id,
				'coffeewagon',
				...['cardcounter', 'pianoplayer', 'deputy'].filter((x) => x !== c.id)
			]);
			const own = steps(s, night).filter(
				(step) =>
					step.kind === 'character' && step.character?.id === c.id && !step.storytellerAbility
			);
			return own.length > 0 ? [[`${c.id} (${night} night)`, c.id, night] as const] : [];
		})
	);

	it('covers the characters on the night sheet', () => {
		expect(cases.length).toBeGreaterThan(100);
	});

	it.each(cases)('%s', (_, id, night) => {
		const s = scenario([
			id,
			'coffeewagon',
			...['cardcounter', 'pianoplayer', 'deputy'].filter((x) => x !== id)
		]).reminder(id, 'coffeewagon', 'Acts Twice');
		const order = ids(s, night);
		// A step before the Coffee Wagon's tonight carries last night's token, which is gone.
		const after = order.indexOf(id) > order.indexOf('coffeewagon');
		expect(order.includes(`${id}:again:${s.seat(id)}`)).toBe(after);
	});
});

describe('night alerts', () => {
	it('says at the step that the player acts twice, and whether the token works', () => {
		const s = scenario(['coffeewagon', 'hexer', 'outlaw', 'apothecary']).reminder(
			'hexer',
			'coffeewagon',
			'Acts Twice'
		);
		expect(nightStepAlerts(s.game, 'hexer', s.characters)).toContainEqual(
			expect.objectContaining({
				kind: 'acts-twice',
				seatId: s.seat('hexer'),
				source: expect.objectContaining({
					characterId: 'coffeewagon',
					seatId: s.seat('coffeewagon')
				}),
				works: true
			})
		);
		const poisoned = s.poisoned('coffeewagon');
		expect(nightStepAlerts(poisoned.game, 'hexer', s.characters)).toContainEqual(
			expect.objectContaining({ kind: 'acts-twice', works: false })
		);
	});
});

describe('once per game abilities', () => {
	it('wakes a spent Matchmaker while she acts twice', () => {
		const spent = scenario(['matchmaker', 'coffeewagon', 'outlaw']).reminder(
			'matchmaker',
			'matchmaker',
			'No Ability'
		);
		const wakes = (s: Scenario) =>
			wakeConditionMet(s.game, 'matchmaker', s.seat('matchmaker'), s.characters, new Set());
		expect(wakes(spent)).toBe(false);
		expect(wakes(spent.reminder('matchmaker', 'coffeewagon', 'Acts Twice'))).toBe(true);
	});

	it('allows two day uses, or one more when spent before today', () => {
		const s = scenario(['gunfighter', 'coffeewagon', 'outlaw']);
		const gunfighter = s.seat('gunfighter');
		expect(dayUsesAllowed(s.game, gunfighter, s.characters, false)).toBe(1);
		expect(dayUsesAllowed(s.game, gunfighter, s.characters, true)).toBe(0);
		const twice = s.reminder('gunfighter', 'coffeewagon', 'Acts Twice');
		expect(dayUsesAllowed(twice.game, gunfighter, s.characters, false)).toBe(2);
		expect(dayUsesAllowed(twice.game, gunfighter, s.characters, true)).toBe(1);
	});

	const use = (s: Scenario, ref: string) =>
		s.do({ type: 'UseAbility', seatId: s.seat(ref), characterId: ref });

	it('lets a Gunfighter acting twice shoot twice in a day, with one No Ability token', () => {
		const s = scenario(['gunfighter', 'coffeewagon', 'outlaw', 'cardcounter']).reminder(
			'gunfighter',
			'coffeewagon',
			'Acts Twice'
		);
		const once = use(s, 'gunfighter');
		const again = use(once, 'gunfighter');
		expect(warnings(again)).toEqual([]);
		expect(
			again.game.seats[s.seat('gunfighter')].reminders.filter((r) => r.label === 'No Ability')
		).toHaveLength(1);
		expect(warnings(use(again, 'gunfighter'))).toEqual(['already-used']);
	});

	it('lets a Gunfighter spent on an earlier day shoot once more while acting twice', () => {
		const spent = use(
			scenario(['gunfighter', 'coffeewagon', 'outlaw', 'cardcounter']),
			'gunfighter'
		).newDay();
		expect(warnings(use(spent, 'gunfighter'))).toEqual(['already-used']);
		const twice = spent.reminder('gunfighter', 'coffeewagon', 'Acts Twice');
		const more = use(twice, 'gunfighter');
		expect(warnings(more)).toEqual([]);
		expect(warnings(use(more, 'gunfighter'))).toEqual(['already-used']);
	});

	it('warns on a second use without the token', () => {
		const once = use(scenario(['gunfighter', 'coffeewagon', 'outlaw']), 'gunfighter');
		expect(warnings(use(once, 'gunfighter'))).toEqual(['already-used']);
	});
});
