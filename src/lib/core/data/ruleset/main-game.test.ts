import { expect, test } from 'vitest';
import { DEFAULT_GAME, builderRuleset } from '../game-characters.ts';
import { ALL_RULESETS, rulesetOf } from './index.ts';
import { MAIN_GAME } from './main-game.ts';

test('a script or builder that names no game plays the main game, one the app has', () => {
	expect(ALL_RULESETS).toContain(MAIN_GAME);
	expect(rulesetOf(undefined)).toBe(MAIN_GAME);
	expect(rulesetOf({ meta: {} })).toBe(MAIN_GAME);
	expect(builderRuleset(undefined)).toBe(MAIN_GAME);
	expect(DEFAULT_GAME).toBe(MAIN_GAME.id);
});
