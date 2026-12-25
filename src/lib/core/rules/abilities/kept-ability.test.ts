/**
 * A dead player's ability kept by another character's token (`keepsAbility`), and a token that
 * impairs only while such a kept ability lasts (`impairs.tokens[].whileKept`), M15g. The
 * Bone Rancher is the official character with both
 * (Bone Rancher): a Minion it kills keeps their ability
 * only while the Bone Rancher has its own, and poisons its nearest Townsfolk either way round
 * only while it still keeps that ability.
 */
import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { abilityState } from './ability.ts';
import { deadCharacters, keepsAbilityWhenDead } from './dead-characters.ts';
import { wokeTonight } from '#lib/core/rules/night/woke-tonight.ts';

// Seating: Ana Hexer, Ben Bungler, Cat Bone Rancher, Dan Retired Ranger, Eve Deputy, Fay Card Counter. The Hexer's
// nearest Townsfolk are Fay (anticlockwise, round the table) and Dan (clockwise, past the
// Outsider and the Demon).
const killed = () =>
	scenario([
		'hexer',
		'bungler',
		'bonerancher',
		'retiredranger',
		'deputy',
		'cardcounter',
		'apothecary'
	])
		.dies('hexer', 'bonerancher')
		.reminder('hexer', 'bonerancher', 'Dead')
		.reminder('hexer', 'bonerancher', 'Has Ability')
		.reminder('retiredranger', 'bonerancher', 'Poisoned');

describe('kept ability (keepsAbility)', () => {
	it('keeps a killed Minion’s ability, and their Townsfolk neighbour poisoned', () => {
		const s = killed();
		expect(abilityState(s.game, s.seat('hexer'), s.characters)).toMatchObject({
			works: true,
			dead: false
		});
		expect(abilityState(s.game, s.seat('retiredranger'), s.characters).works).toBe(false);
		expect(wokeTonight(s.game, s.seat('hexer'), s.characters, 'other')).toBe(true);
	});

	it('ends both when the Bone Rancher dies', () => {
		const s = killed().dies('bonerancher');
		expect(keepsAbilityWhenDead(s.game, s.seat('hexer'), s.characters)).toBe(false);
		expect(abilityState(s.game, s.seat('hexer'), s.characters)).toMatchObject({
			works: false,
			dead: true
		});
		expect(abilityState(s.game, s.seat('retiredranger'), s.characters).works).toBe(true);
		expect(deadCharacters(s.game, s.characters).has('hexer')).toBe(true);
		expect(wokeTonight(s.game, s.seat('hexer'), s.characters, 'other')).toBe(false);
	});

	it('ends both while the Bone Rancher is poisoned', () => {
		const s = killed().poisoned('bonerancher');
		expect(abilityState(s.game, s.seat('hexer'), s.characters).works).toBe(false);
		expect(abilityState(s.game, s.seat('retiredranger'), s.characters).works).toBe(true);
		// The dead Minion still counts as having its ability for waking: a poisoned player still wakes.
		expect(keepsAbilityWhenDead(s.game, s.seat('hexer'), s.characters)).toBe(true);
	});

	it('ends both once the Bone Rancher becomes another Demon', () => {
		const s = killed().becomes('bonerancher', 'liarking');
		expect(keepsAbilityWhenDead(s.game, s.seat('hexer'), s.characters)).toBe(false);
		expect(abilityState(s.game, s.seat('hexer'), s.characters).works).toBe(false);
		expect(abilityState(s.game, s.seat('retiredranger'), s.characters).works).toBe(true);
	});

	it('cures the neighbour once the dead Minion is no longer a Minion', () => {
		const s = killed().becomes('hexer', 'saloonowner');
		expect(abilityState(s.game, s.seat('hexer'), s.characters).dead).toBe(true);
		expect(abilityState(s.game, s.seat('retiredranger'), s.characters).works).toBe(true);
	});

	it('takes the dead Minion’s ability away while they are poisoned, but not the neighbour’s poison', () => {
		const s = killed().poisoned('hexer');
		expect(abilityState(s.game, s.seat('hexer'), s.characters).works).toBe(false);
		expect(abilityState(s.game, s.seat('retiredranger'), s.characters).works).toBe(false);
	});

	it('poisons only a nearest Townsfolk of a Minion who keeps their ability', () => {
		// Eve is not the Hexer's nearest Townsfolk either way, so a Poisoned token there does nothing.
		const s = killed().reminder('deputy', 'bonerancher', 'Poisoned');
		expect(abilityState(s.game, s.seat('deputy'), s.characters).works).toBe(true);
		// Fay is, round the table the other way.
		const t = killed().reminder('cardcounter', 'bonerancher', 'Poisoned');
		expect(abilityState(t.game, t.seat('cardcounter'), t.characters).works).toBe(false);
	});

	it('poisons nobody when no Minion keeps their ability', () => {
		const s = scenario([
			'hexer',
			'bungler',
			'bonerancher',
			'retiredranger',
			'deputy',
			'cardcounter',
			'apothecary'
		]).reminder('retiredranger', 'bonerancher', 'Poisoned');
		expect(abilityState(s.game, s.seat('retiredranger'), s.characters).works).toBe(true);
	});
});

describe('impairs whileKept', () => {
	const reminders = ['Has Ability', 'Poisoned'];
	it('reads a token and an optional nearest type', () => {
		const issues = new Issues();
		const out = parseCharacterRules(
			{
				impairs: {
					tokens: {
						Poisoned: {
							reason: 'poisoned',
							on: 'carrier',
							whileKept: { token: 'Has Ability', nearest: 'townsfolk' }
						}
					}
				}
			},
			'rules',
			issues,
			reminders
		);
		expect(issues.list).toEqual([]);
		expect(out?.impairs?.tokens?.Poisoned?.whileKept).toEqual({
			token: 'Has Ability',
			nearest: 'townsfolk'
		});
	});

	it('rejects a token the character does not have', () => {
		const issues = new Issues();
		parseCharacterRules(
			{
				impairs: {
					tokens: { Poisoned: { reason: 'poisoned', on: 'carrier', whileKept: { token: 'Safe' } } }
				}
			},
			'rules',
			issues,
			reminders
		);
		expect(issues.list).toEqual([
			expect.stringMatching(/^rules.impairs.tokens.Poisoned.whileKept.token: /)
		]);
	});
});
