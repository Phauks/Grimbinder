import { describe, expect, it } from 'vitest';
import { testGameCharacter } from '#lib/core/testing/game-data.ts';
import { seesGrimoire } from './sees-grimoire.ts';

describe('seesGrimoire', () => {
	// Peeping Tom: the Peeping Tom sees the Grimoire each night.
	it('is true for the Peeping Tom', () => {
		expect(seesGrimoire(testGameCharacter('peepingtom'))).toBe(true);
	});

	// Black Lace: the Black Lace looks at it on the first night.
	it('is true for the Black Lace', () => {
		expect(seesGrimoire(testGameCharacter('blacklace'))).toBe(true);
	});

	// Apothecary: chooses a player, never sees the Grimoire.
	it('is false for a character that does not see it', () => {
		expect(seesGrimoire(testGameCharacter('apothecary'))).toBe(false);
	});
});
