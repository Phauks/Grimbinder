/**
 * Vortox: the one rules test its tests file (`src/lib/core/data/rules/vortox.tests.json`) can't
 * hold yet: it plays a custom character, which a tests file's script can't define.
 *
 * Wiki: https://wiki.bloodontheclocktower.com/Vortox
 */
import { describe, expect, it } from 'vitest';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { castWith, testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import { reliability } from '#lib/core/rules/night/info/reliability.ts';

describe('Vortox', () => {
	describe('Townsfolk information is false (its falseInfo rule)', () => {
		it('a custom character with the same rule makes its types false', () => {
			const issues = new Issues();
			const fog = parseCharacter(
				{
					id: 'fogbank',
					name: 'Fogbank',
					team: 'minion',
					ability: 'Outsider abilities yield false info.',
					rules: { falseInfo: { types: ['outsider'] } }
				},
				'[0]',
				issues,
				{ strict: false, scriptFields: true }
			);
			expect(issues.list).toEqual([]);
			const all = new Map([...testCharacters, [fog!.id, fog!]]);
			const { game: g, seats } = castWith({ characters: all })([
				'chef',
				'recluse',
				'imp',
				'fogbank',
				'monk'
			]);
			expect(reliability(g, seats[1], 'recluse', all)).toMatchObject({
				mustBeFalse: true,
				falseBy: 'fogbank'
			});
			expect(reliability(g, seats[0], 'chef', all).mustBeFalse).toBeUndefined();
		});
	});
});
