import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import { testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import { ruleStacks } from './rule-stacks.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';

const ids = (...names: string[]) => names as CharacterId[];

// Fabled and Loric are separate character types
// (Fabled, Loric).
describe('ruleStacks', () => {
	it('puts the Fabled in one stack and the Loric in another, Fabled first', () => {
		expect(
			ruleStacks(ids('housebrew', 'luckyhorseshoe', 'houseexceptions'), testCharacters)
		).toEqual([
			{ kind: 'fabled', label: 'Fabled', ids: ['luckyhorseshoe', 'houseexceptions'] },
			{ kind: 'loric', label: 'Loric', ids: ['housebrew'] }
		]);
	});

	it('leaves out an empty stack', () => {
		expect(ruleStacks(ids('luckyhorseshoe'), testCharacters).map((s) => s.kind)).toEqual([
			'fabled'
		]);
		expect(ruleStacks(ids('housebrew'), testCharacters).map((s) => s.kind)).toEqual(['loric']);
		expect(ruleStacks([], testCharacters)).toEqual([]);
	});

	it("stacks by the game's own rule types, named in its words", () => {
		const omens = {
			...BOTC,
			types: [
				...BOTC.types.filter((t) => t.id !== 'loric'),
				{ id: 'loric', one: 'Omen', many: 'Omens', role: 'rule' as const }
			]
		};
		expect(ruleStacks(ids('housebrew', 'luckyhorseshoe'), testCharacters, omens)).toEqual([
			{ kind: 'fabled', label: 'Fabled', ids: ['luckyhorseshoe'] },
			{ kind: 'loric', label: 'Omens', ids: ['housebrew'] }
		]);
		const none = { ...BOTC, types: BOTC.types.filter((t) => t.role !== 'rule') };
		expect(ruleStacks(ids('luckyhorseshoe'), testCharacters, none)).toEqual([]);
	});
});
