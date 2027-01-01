import { afterEach, expect, it } from 'vitest';
import { gameSettings } from './game-settings.svelte.ts';

afterEach(() => {
	gameSettings.hosted = undefined;
	localStorage.clear();
});

it('turns off someone running the game at once for the one the room is playing, on any page', () => {
	gameSettings.set('played', { standIn: true });
	gameSettings.set('saved', { standIn: true });
	gameSettings.hosted = 'played';
	// No game's screen is open here.
	expect(gameSettings.gameId).toBeUndefined();
	gameSettings.setStandIn(false);
	expect(gameSettings.of('played').standIn).toBe(false);
	expect(gameSettings.of('new').standIn).toBe(false);
	expect(gameSettings.of('saved').standIn).toBe(true);
});
