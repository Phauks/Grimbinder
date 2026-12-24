import type { Page } from '@playwright/test';
import mafia from '../src/lib/core/testing/games/mafia.game.json' with { type: 'json' };
import werewolf from '../src/lib/core/testing/games/werewolf.game.json' with { type: 'json' };

const FILES = { werewolf, mafia };

/**
 * Puts a game that comes from the Workshop (Trevor, 2026-12-23: "Werewolf and Mafia should not
 * be built into the app") in the Library before the page's first load, as a download leaves it.
 */
export const addGameFiles = (page: Page, ...games: (keyof typeof FILES)[]): Promise<void> =>
	addToLibrary(
		page,
		games.map((game) => FILES[game])
	);

/** Classic Mafia keeping numbers for each player (its `playerStats` part). */
export const addMafiaWithStats = (page: Page, playerStats: readonly object[]): Promise<void> =>
	addToLibrary(page, [{ ...mafia, game: { ...mafia.game, playerStats } }]);

async function addToLibrary(page: Page, games: readonly object[]): Promise<void> {
	await page.addInitScript((files) => {
		const key = 'grim-games:custom-games:v1';
		if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(files));
	}, games);
}
