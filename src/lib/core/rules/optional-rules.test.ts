/**
 * Characters' optional rules: chosen at the start, on or off per game (Trevor, 2026-10-30).
 * Wiki: Second Wind (its optional rule is the first built).
 */
import { describe, expect, it } from 'vitest';
import { rulesIn, rulesOf } from '#lib/core/data/rules-of.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import type { Command } from '#lib/core/engine/index.ts';
import { castGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { optionalRuleChoices } from './optional-rules.ts';

const secondwind: Command = { type: 'AddRuleCharacter', characterId: 'secondwind' };
const on: Command = { type: 'SetOptionalRule', characterId: 'secondwind', on: true };
const cast = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'outlaw'];

describe('optional rules', () => {
	it('lists the characters in play with one, off until the game turns it on', () => {
		const off = castGame(cast, secondwind);
		expect(optionalRuleChoices(off.game, characters)).toContainEqual(
			expect.objectContaining({ characterId: 'secondwind', on: false })
		);
		const chosen = castGame(cast, secondwind, on);
		expect(optionalRuleChoices(chosen.game, characters)).toContainEqual(
			expect.objectContaining({ characterId: 'secondwind', on: true })
		);
	});

	// Taxidermist: our own short wording shows beside the switch
	// in place of the wiki's line (Trevor, 2026-11-06).
	it('carries our own wording of the rule when its rules block has one', () => {
		const { game } = castGame(['cardcounter', 'pianoplayer', 'deputy', 'taxidermist', 'outlaw']);
		expect(optionalRuleChoices(game, characters)).toContainEqual({
			characterId: 'taxidermist',
			on: false,
			text: 'The Taxidermist may change a Stranger. If a Stranger becomes a non-Stranger, their token in the Town Square changes.'
		});
	});

	it('replaces the rules it names in a game that turns it on', () => {
		const { game } = castGame(cast, secondwind);
		expect(rulesIn(game, 'secondwind', characters)?.reincarnates).toEqual({ first: 4 });
		const chosen = castGame(cast, secondwind, on);
		expect(rulesIn(chosen.game, 'secondwind', characters)?.reincarnates).toEqual({
			first: 4,
			demonTo: 'minion'
		});
		expect(rulesOf('secondwind', characters)?.reincarnates).toEqual({ first: 4 });
	});

	it('turns off again', () => {
		const { game } = castGame(cast, secondwind, on, {
			type: 'SetOptionalRule',
			characterId: 'secondwind',
			on: false
		});
		expect(game.optionalRules).toBeUndefined();
	});

	it('refuses a character with no optional rule', () => {
		expect(() =>
			castGame(cast, { type: 'SetOptionalRule', characterId: 'cardcounter', on: true })
		).toThrow();
	});

	it('never nests an optional rule in another', () => {
		const issues = new Issues();
		parseCharacterRules({ optionalRule: { optionalRule: {} } }, 'x', issues);
		expect(issues.list).toEqual([
			'x.optionalRule.optionalRule: an optional rule has no optional rule of its own'
		]);
	});
});
