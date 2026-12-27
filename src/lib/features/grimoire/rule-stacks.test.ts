import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import { testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import { ruleStacks } from './rule-stacks.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';

const ids = (...names: string[]) => names as CharacterId[];

// Fabled and Loric are separate character types
// (Fabled, Loric).
describe('ruleStacks', () => {
	it('puts the Fabled in one stack and the Loric in another, Fabled first', () => {
		expect(
			ruleStacks(ids('housebrew', 'luckyhorseshoe', 'houseexceptions'), testCharacters)
		).toEqual([
			{ kind: 'fabled', label: 'Omens', ids: ['luckyhorseshoe', 'houseexceptions'] },
			{ kind: 'loric', label: 'Edicts', ids: ['housebrew'] }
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
		const laws = {
			...MAIN_GAME,
			types: [
				...MAIN_GAME.types.filter((t) => t.id !== 'loric'),
				{ id: 'loric', one: 'Law', many: 'Laws', role: 'rule' as const }
			]
		};
		expect(ruleStacks(ids('housebrew', 'luckyhorseshoe'), testCharacters, laws)).toEqual([
			{ kind: 'fabled', label: 'Omens', ids: ['luckyhorseshoe'] },
			{ kind: 'loric', label: 'Laws', ids: ['housebrew'] }
		]);
		const none = { ...MAIN_GAME, types: MAIN_GAME.types.filter((t) => t.role !== 'rule') };
		expect(ruleStacks(ids('luckyhorseshoe'), testCharacters, none)).toEqual([]);
	});
});
