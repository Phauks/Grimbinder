import { expect, test } from 'vitest';
import { DEFAULT_GAME, builderRuleset } from '../game-characters.ts';
import { rulesetById, rulesetOf } from './index.ts';
import { MAIN_GAME } from './main-game.ts';

test('a script or builder that names no game plays the main game, one the app has', () => {
	expect(rulesetById(MAIN_GAME.id)).toBe(MAIN_GAME);
	expect(rulesetOf(undefined)).toBe(MAIN_GAME);
	expect(rulesetOf({ meta: {} })).toBe(MAIN_GAME);
	expect(builderRuleset(undefined)).toBe(MAIN_GAME);
	expect(DEFAULT_GAME).toBe(MAIN_GAME.id);
});
