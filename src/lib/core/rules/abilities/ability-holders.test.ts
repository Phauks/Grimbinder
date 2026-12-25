/**
 * Who has a character's ability (`abilityHolders`, `abilitiesOfSeat`): a borrowed ability is the
 * whole ability, used where the character's own is (Trevor, 2026-11-03).
 *
 * Wiki: Gunsmith
 * Wiki: Pony Express Rider
 * Wiki: Assayer
 * Wiki: Understudy
 */
import { describe, expect, it } from 'vitest';
import type { Script } from '#lib/core/data/index.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { changeableSeats, characterChanger } from './becomes.ts';
import {
	abilitiesOfSeat,
	abilityHolders,
	hasAbilityOf,
	withGainedSteps
} from './gained-abilities.ts';
import { nightOrder, type NightStep } from '#lib/core/rules/night/night-order.ts';
import { stepHolders } from '#lib/core/rules/night/board-steps.ts';
import { gainedPartnerJinx } from '#lib/core/rules/jinxes/jinx-effects.ts';

const BASE_IDS = [
	'gunsmith',
	'outlaw',
	'ponyexpressrider',
	'runawayheiress',
	'cardcounter',
	'assayer',
	'apothecary',
	'understudy',
	'impostor'
];

const scriptOf = (ids: string[]): Script => ({
	meta: { name: 'Holders' },
	entries: ids.map((id) => ({ kind: 'official' as const, id }))
});

describe('abilityHolders', () => {
	const script = scriptOf([
		'gunsmith',
		'outlaw',
		'ponyexpressrider',
		'runawayheiress',
		'cardcounter',
		'assayer',
		'apothecary',
		'understudy',
		'impostor'
	]);
	// Seat 0 the Outlaw, 1 the Gunsmith, 2 the Runaway Heiress, 3 the Card Counter, 4 the Apothecary.
	const base = scenario(['outlaw', 'gunsmith', 'runawayheiress', 'cardcounter', 'apothecary'], {
		script
	});
	const boffinHuntsman = base.do((s) => ({
		type: 'SetHeldAbility',
		seatId: s.seat('outlaw'),
		via: 'gunsmith',
		characterId: 'ponyexpressrider'
	}));

	it('lists a player by their own character', () => {
		expect(abilityHolders(base.game, 'cardcounter', base.characters)).toEqual([
			base.seat('cardcounter')
		]);
		expect(abilitiesOfSeat(base.game, base.seat('cardcounter'), base.characters)).toEqual([
			{ characterId: 'cardcounter', how: 'own' }
		]);
	});

	it('lists the Demon the Gunsmith gave a good ability to', () => {
		// The Gunsmith's page: the Demon has a not-in-play good ability.
		const s = boffinHuntsman;
		expect(abilityHolders(s.game, 'ponyexpressrider', s.characters)).toEqual([s.seat('outlaw')]);
		expect(hasAbilityOf(s.game, s.seat('outlaw'), 'ponyexpressrider', s.characters)).toBe(true);
		// Only while the Gunsmith's ability works.
		const poisoned = s.poisoned('gunsmith');
		expect(abilityHolders(poisoned.game, 'ponyexpressrider', poisoned.characters)).toEqual([]);
	});

	it("runs a Gunsmith-given night ability at its step through the same query (the Pony Express Rider's)", () => {
		// The Pony Express Rider's page: at night they may choose a player, and the Runaway Heiress, if chosen,
		// becomes a not-in-play Townsfolk.
		const s = boffinHuntsman.newDay();
		expect(characterChanger(s.game, 'ponyexpressrider', s.characters)).toBe(s.seat('outlaw'));
		expect(changeableSeats(s.game, 'ponyexpressrider', s.characters)).toEqual([
			s.seat('runawayheiress')
		]);
		const data = testGameData();
		const inPlay = s.game.seating.flatMap((id) => {
			const c = s.characters.get(s.game.seats[id].characterId ?? '');
			return c ? [c] : [];
		});
		const steps = nightOrder({ night: 'other', sheet: data.nightSheet, inPlay, players: 5 }).steps;
		const gained = withGainedSteps(
			steps,
			s.game,
			s.characters,
			'other',
			data.nightSheet.otherNight
		).find((step) => step.gained?.characterId === 'ponyexpressrider');
		expect(gained?.gained).toMatchObject({ seatId: s.seat('outlaw'), status: 'has-ability' });
		// Once used, its No Ability on the Demon ends it.
		const used = s.reminder('outlaw', 'ponyexpressrider', 'No Ability');
		expect(characterChanger(used.game, 'ponyexpressrider', used.characters)).toBe(undefined);
	});

	it("lists the Assayer with their Minion's ability by token", () => {
		// The Assayer's page: they have a not-in-play Minion ability.
		const s = scenario(['apothecary', 'cardcounter', 'outlaw'], { script })
			.do((at) => ({ type: 'SetAlignment', seatId: at.seat(0), alignment: 'good' }))
			.reminder(0, 'assayer', 'Is The Assayer');
		expect(abilitiesOfSeat(s.game, s.seat(0), s.characters)).toEqual([
			{ characterId: 'assayer', how: 'own' },
			{ characterId: 'apothecary', how: 'token', via: 'assayer' }
		]);
		expect(abilityHolders(s.game, 'apothecary', s.characters)).toEqual([s.seat(0)]);
	});

	it('gives the Assayer a Minion ability from Gain ability, keeping their own token', () => {
		const s = scenario(['assayer', 'cardcounter', 'outlaw', 'apothecary'], {
			script: scriptOf([...BASE_IDS, 'hexer', 'peepingtom'])
		})
			.reminder('assayer', 'assayer', 'Is The Assayer')
			.do((at) => ({
				type: 'GiveAbility',
				seatId: at.seat('assayer'),
				ability: { characterId: 'hexer', via: 'assayer' }
			}));
		const seat = s.seat('assayer');
		expect(s.game.seats[seat].characterId).toBe('assayer');
		expect(s.game.seats[seat].alignment).toBe('good');
		expect(s.game.seats[seat].reminders.map((r) => r.label)).toContain('Is The Assayer');
		expect(abilitiesOfSeat(s.game, seat, s.characters)).toEqual([
			{ characterId: 'assayer', how: 'own' },
			{ characterId: 'hexer', how: 'held', via: 'assayer' }
		]);
		expect(hasAbilityOf(s.game, seat, 'hexer', s.characters)).toBe(true);
	});

	it('never wakes the Assayer with the Minions', () => {
		const s = scenario(['assayer', 'cardcounter', 'outlaw', 'apothecary'], {
			script: scriptOf([...BASE_IDS, 'hexer'])
		}).do((at) => ({
			type: 'GiveAbility',
			seatId: at.seat('assayer'),
			ability: { characterId: 'hexer', via: 'assayer' }
		}));
		const minionInfo = { id: 'minioninfo', kind: 'marker' } as NightStep;
		expect(stepHolders(s.game, minionInfo, s.characters)).toEqual([s.seat('apothecary')]);
	});

	it("reads the Assayer's jinx with the Minion ability they were given", () => {
		const s = scenario(['assayer', 'cardcounter', 'outlaw', 'apothecary'], {
			script: scriptOf([...BASE_IDS, 'peepingtom'])
		}).do((at) => ({
			type: 'GiveAbility',
			seatId: at.seat('assayer'),
			ability: { characterId: 'peepingtom', via: 'assayer' }
		}));
		expect(gainedPartnerJinx(s.game, s.seat('assayer'), s.characters)).toMatchObject({
			owner: 'assayer',
			partner: 'peepingtom'
		});
	});

	it('never lists a Drunk who thinks they have the token', () => {
		// The Drunk's page: they think they are a Townsfolk, and have no ability.
		const s = scenario(['understudy', 'cardcounter', 'outlaw'], { script }).drunk(0);
		expect(abilityHolders(s.game, 'understudy', s.characters)).toEqual([]);
	});
});
