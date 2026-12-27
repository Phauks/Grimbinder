/** Whale Buffet's choose-your-own: https://whalebuffet.com/ */
import { describe, expect, it } from 'vitest';
import { testGameCast, testGameData } from '#lib/core/testing/game-data.ts';
import { baseCounts } from '#lib/core/rules/setup/distribution.ts';
import { chooseOptions, dealTypes } from './choose.ts';
import { modeById } from '#lib/core/testing/game-modes/index.ts';
import { modeCharacters } from './pool.ts';

const data = testGameData();
const whale = modeById('whale-buffet')!;
const characters = modeCharacters(whale, [], data.characters);

describe('dealTypes', () => {
	it('deals exactly the setup counts', () => {
		const types = dealTypes(baseCounts(9), Math.random);
		expect(types).toHaveLength(9);
		expect(types.filter((t) => t === 'outsider')).toHaveLength(2);
		expect(types.filter((t) => t === 'demon')).toHaveLength(1);
	});

	it('deals a game’s own types', () => {
		const types = dealTypes({ villager: 3, werewolf: 1 }, () => 0.5);
		expect(types.toSorted()).toEqual(['villager', 'villager', 'villager', 'werewolf']);
	});
});

describe('chooseOptions', () => {
	it('offers a Demon the Rainmaker, and no Minion', () => {
		const demon = chooseOptions(whale, characters, 'demon').map((c) => c.id);
		const minion = chooseOptions(whale, characters, 'minion').map((c) => c.id);
		expect(demon).toContain('rainmaker');
		expect(demon).toContain('outlaw');
		expect(minion).not.toContain('rainmaker');
		expect(minion).not.toContain('patsy');
	});

	it('leaves out Drunk and Pretender, and lets two players choose the same character', () => {
		const outsiders = chooseOptions(whale, characters, 'outsider', ['folkhero']).map((c) => c.id);
		expect(outsiders).not.toContain('impostor');
		expect(outsiders).not.toContain('pretender');
		expect(outsiders).toContain('folkhero');
	});

	it('takes a chosen character away when duplicates are not allowed', () => {
		const standard = modeById('standard')!;
		const tb = testGameCast('first-round');
		expect(
			chooseOptions(standard, tb, 'townsfolk', ['cardcounter']).map((c) => c.id)
		).not.toContain('cardcounter');
	});
});
