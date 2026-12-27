import { describe, expect, it } from 'vitest';
import type { Character } from '#lib/core/data/index.ts';
import { testGameCharacters, testGameData } from '#lib/core/testing/game-data.ts';
import { cardsOfCharacter, characterCardsFor } from './character-cards.ts';

const data = testGameData();

describe('character cards', () => {
	it('load only for characters on the script, in script order', () => {
		const ids = ['whisperingcanyon', 'cardcounter', 'tempter'];
		expect(characterCardsFor(ids, testGameCharacters()).map((c) => c.characterId)).toEqual([
			'whisperingcanyon',
			'tempter'
		]);
		expect(characterCardsFor(['cardcounter'], testGameCharacters())).toEqual([]);
	});

	it('have ids that cannot clash with standard or custom ones', () => {
		expect(
			characterCardsFor(['tempter', 'whisperingcanyon'], testGameCharacters()).map((c) => c.id)
		).toEqual(['character:tempter:secret-word', 'character:whisperingcanyon:secret-phrase']);
	});

	it("are only the secret word, phrase and goal, in Trevor's wording, until he approves more", () => {
		const all = characterCardsFor([...data.byId.keys()], testGameCharacters());
		expect(all.map((c) => [c.characterId, c.source]).sort()).toEqual([
			['sidequests', 'own'],
			['tempter', 'own'],
			['whisperingcanyon', 'own']
		]);
	});

	// The Tempter's rules block, given to a custom character.
	it('come from a custom character’s own infoCard rule', () => {
		const custom: Character = {
			...data.byId.get('tempter')!,
			id: 'whisperer',
			name: 'Whisperer',
			rules: { infoCard: 'secret-phrase' }
		};
		expect(cardsOfCharacter(custom)).toMatchObject([
			{ id: 'character:whisperer:secret-phrase', fillKey: 'info-tokens.fill.phrase' }
		]);
		expect(characterCardsFor(['whisperer'], testGameCharacters())).toEqual([]);
	});
});
