/**
 * Borrowed abilities bring their reminder tokens (plan M50, Trevor 2026-11-04: "if a character
 * also has the ability of a character, we need to make sure we have the reminder tokens to
 * facilitate that ability"). Every way a player, or the Storyteller, has another character's
 * ability lists that character, so its reminders are in the bank and placing one never warns
 * that the character isn't in play.
 *
 * Wiki: Gunsmith,
 * Mountain Man,
 * Jack of All Trades,
 * Quack
 */
import { describe, expect, it } from 'vitest';
import type { Script } from '#lib/core/data/index.ts';
import type { Command } from '#lib/core/engine/index.ts';
import { warned } from '#lib/core/model/fixtures.test-support.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { borrowedAbilities, borrowedAbilitiesOf } from './borrowed-abilities.ts';

/** Placing `label` of `characterId` on `on`: the warnings it raises. */
const placing = (s: Scenario, on: string, characterId: string, label: string) =>
	warned(s.session, s.ctx, {
		type: 'AddReminder',
		seatId: s.seat(on),
		reminder: { characterId, label }
	} as Command);

describe('borrowedAbilities', () => {
	it("lists the Newlywed a Gunsmith's Demon holds, so its No Ability reminder needs no warning", () => {
		const before = scenario(['gunsmith', 'outlaw', 'starwitness', 'cardcounter', 'pianoplayer']);
		expect(borrowedAbilities(before.game, before.characters).has('newlywed')).toBe(false);
		expect(placing(before, 'outlaw', 'newlywed', 'No Ability')).toEqual([
			'reminder-character-not-in-play'
		]);
		const s = before.do((s) => ({
			type: 'SetHeldAbility',
			seatId: s.seat('outlaw'),
			via: 'gunsmith',
			characterId: 'newlywed'
		}));
		expect(borrowedAbilities(s.game, s.characters).get('newlywed')).toBe(true);
		expect(placing(s, 'outlaw', 'newlywed', 'No Ability')).toEqual([]);
	});

	it('lists the Deputy a Jack of All Trades gained, living or dead', () => {
		// The same with the Deputy, whose Safe reminder the Jack of All Trades's choice needs.
		const s = scenario([
			'jackofalltrades',
			'cardcounter',
			'pianoplayer',
			'hexer',
			'plaguerider'
		]).do((s) => ({
			type: 'GiveAbility',
			seatId: s.seat('jackofalltrades'),
			ability: { characterId: 'deputy', via: 'jackofalltrades' }
		}));
		expect(borrowedAbilities(s.game, s.characters).get('deputy')).toBe(true);
		expect(placing(s, 'cardcounter', 'deputy', 'Safe')).toEqual([]);
		// Dead, the holder's reminders stay to hand but no longer count as a living holder's.
		const dead = s.dies('jackofalltrades');
		expect(borrowedAbilities(dead.game, dead.characters).get('deputy')).toBe(false);
	});

	it('lists a Minion ability the Storyteller gained from the Quack', () => {
		const s = scenario(['quack', 'outlaw', 'deputy', 'pianoplayer', 'cardcounter'])
			.dies('quack', 'execution')
			.do({ type: 'SetStorytellerAbility', via: 'quack', characterId: 'apothecary' });
		expect(borrowedAbilities(s.game, s.characters).get('apothecary')).toBe(true);
		expect(placing(s, 'deputy', 'apothecary', 'Poisoned')).toEqual([]);
	});

	it("never lists a seat's own character", () => {
		const s = scenario(['deputy', 'outlaw', 'cardcounter', 'pianoplayer', 'apothecary']);
		expect(borrowedAbilities(s.game, s.characters).size).toBe(0);
	});
});

describe('borrowedAbilitiesOf', () => {
	it("lists the Mountain Man's Outsider abilities, never the Mountain Man's own", () => {
		const script: Script = {
			entries: [
				'mountainman',
				'bungler',
				'hiredhand',
				'loner',
				'telegraphoperator',
				'outlaw',
				'pianoplayer',
				'deputy'
			].map((id) => ({ kind: 'official', id }))
		};
		const s = scenario(['mountainman', 'telegraphoperator', 'outlaw', 'pianoplayer', 'deputy'], {
			script
		});
		const ids = borrowedAbilitiesOf(s.game, s.seat('mountainman'), s.characters).map(
			(a) => a.characterId
		);
		expect(ids.sort()).toEqual(['bungler', 'hiredhand', 'loner']);
	});

	it('lists an ability given by hand, and nothing for a player with none', () => {
		const s = scenario(['cardcounter', 'outlaw', 'pianoplayer', 'apothecary', 'folkhero']);
		expect(borrowedAbilitiesOf(s.game, s.seat('cardcounter'), s.characters)).toEqual([]);
		const given = s.do((x) => ({
			type: 'GiveAbility',
			seatId: x.seat('cardcounter'),
			ability: { characterId: 'deputy' }
		}));
		expect(borrowedAbilitiesOf(given.game, s.seat('cardcounter'), s.characters)).toEqual([
			{ characterId: 'deputy', works: true }
		]);
	});
});
