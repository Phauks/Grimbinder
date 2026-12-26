import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { keepInfoTokensGame, storedInfoTokensGame } from './info-tokens-game.ts';

const items = new Map<string, string>();
beforeEach(() => {
	items.clear();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key)
	});
});
afterEach(() => vi.unstubAllGlobals());

it('opens on the first game, then on the game chosen last', () => {
	expect(storedInfoTokensGame()).toBe(FIRST_GAME.id);
	keepInfoTokensGame(MAIN_GAME.id);
	expect(storedInfoTokensGame()).toBe(MAIN_GAME.id);
	keepInfoTokensGame('chess');
	expect(storedInfoTokensGame()).toBe(FIRST_GAME.id);
});
