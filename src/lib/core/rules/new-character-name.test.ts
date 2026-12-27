import { describe, expect, it } from 'vitest';
import { characterIdFor } from './character-builder.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { CHARACTER_NAME_POOL, randomCharacterName } from './new-character-name.ts';

const played = testGameData().characters.map((c) => c.name.toLowerCase());

describe('randomCharacterName', () => {
	it('never gives the name of one the main game has, and each makes its own id', () => {
		expect(CHARACTER_NAME_POOL.filter((n) => played.includes(n.toLowerCase()))).toEqual([]);
		const ids = CHARACTER_NAME_POOL.map(characterIdFor);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids.every((id) => /^[a-z]+$/.test(id))).toBe(true);
	});

	it('skips names already taken', () => {
		const taken = CHARACTER_NAME_POOL.slice(1);
		expect(randomCharacterName(taken, () => 0.99)).toBe(CHARACTER_NAME_POOL[0]);
	});

	it('numbers a name when every one is taken', () => {
		const taken = [...CHARACTER_NAME_POOL, `${CHARACTER_NAME_POOL[0]} 2`];
		expect(randomCharacterName(taken, () => 0)).toBe(`${CHARACTER_NAME_POOL[0]} 3`);
	});
});
