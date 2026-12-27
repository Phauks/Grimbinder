import { describe, expect, it } from 'vitest';
import { standardInfoTokens } from '#lib/core/data/info-tokens.ts';
import { teamInfoSteps } from '#lib/core/rules/night/team-info.ts';
import { splitPlayers } from '#lib/core/rules/setup/distribution.ts';
import { MAIN_GAME } from './main-game.ts';
import { inTypeWords, typeForms } from './type-text.ts';
import type { Ruleset } from './types.ts';

/** The main game with its types renamed, as a variant of it would be. */
const RENAMED: Ruleset = {
	...MAIN_GAME,
	id: 'renamed',
	types: MAIN_GAME.types.map((type) =>
		type.id === 'demon'
			? { ...type, one: 'Ogre', many: 'Ogres' }
			: type.id === 'outsider'
				? { ...type, one: 'Misfit', many: 'Misfits' }
				: type
	)
};

describe('character type names in the engine’s sentences', () => {
	const line = '{demon_A} and {outsider_a}: {demon_many}, one {outsider_one}';

	it('reads in the game’s own words, with the right article', () => {
		expect(inTypeWords(line, MAIN_GAME)).toBe('A Beast and an Outcast: Beasts, one Outcast');
		expect(inTypeWords(line, RENAMED)).toBe('An Ogre and a Misfit: Ogres, one Misfit');
	});

	it('names a type the game has none of as the main game does, and late players generically', () => {
		const few: Ruleset = { ...MAIN_GAME, types: MAIN_GAME.types.filter((t) => t.role !== 'joins') };
		expect(inTypeWords('{traveller_many}', few)).toBe('Late players');
		const none: Ruleset = { ...MAIN_GAME, types: [] };
		expect(inTypeWords('{demon_many}', none)).toBe('Beasts');
	});

	it('leaves other braces alone', () => {
		expect(inTypeWords('{name} is {demon_a}', RENAMED)).toBe('{name} is an Ogre');
	});

	it('gives messages every form', () => {
		expect(typeForms(RENAMED)).toMatchObject({ demon_one: 'Ogre', demon_A: 'An Ogre' });
	});

	it('names the night’s team info, the cards and setup warnings', () => {
		const [minions, demon] = teamInfoSteps(RENAMED);
		expect(minions?.first).toBe(
			'Wake the Henchmen together. Show them the Ogre. Show them the other Henchmen.'
		);
		expect(demon?.name).toBe('Ogre info');
		expect(standardInfoTokens(RENAMED)[0]?.text).toBe('This is the Ogre');
		expect(standardInfoTokens(MAIN_GAME)[0]?.text).toBe('This is the Beast');
		expect(splitPlayers(4, 0, MAIN_GAME).warnings.join()).toContain('who are not Strangers');
	});
});
