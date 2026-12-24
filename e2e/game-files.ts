import type { Page } from '@playwright/test';
import mafia from '../src/lib/core/testing/games/mafia.game.json' with { type: 'json' };
import werewolf from '../src/lib/core/testing/games/werewolf.game.json' with { type: 'json' };

/** Werewolf's file, for a test that makes something of its parts. */
export const WEREWOLF_FILE = werewolf;

const FILES = { werewolf, mafia };
/** Workshop items they were downloaded as; no such items are on the test server. */
const ITEMS = { werewolf: 'werewolf00', mafia: 'mafia00000' };

/**
 * Puts a game that comes from the Workshop (Trevor, 2026-12-23: "Werewolf and Mafia should not
 * be built into the app") in the Library before the page's first load, as a download leaves it.
 */
export const addGameFiles = (page: Page, ...games: (keyof typeof FILES)[]): Promise<void> =>
	addToLibrary(
		page,
		games.map((game) => ({ file: FILES[game], item: ITEMS[game] }))
	);

/** Classic Mafia keeping numbers for each player (its `playerStats` part). */
export const addMafiaWithStats = (page: Page, playerStats: readonly object[]): Promise<void> =>
	addToLibrary(page, [
		{
			file: { ...FILES.mafia, game: { ...FILES.mafia.game, playerStats } },
			item: ITEMS.mafia
		}
	]);

interface GameFile {
	file: { id: string; version: number; game?: object };
	item: string;
}

async function addToLibrary(page: Page, games: readonly GameFile[]): Promise<void> {
	await page.addInitScript((added) => {
		const keep = (key: string, value: unknown) => {
			if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
		};
		keep(
			'grim-games:custom-games:v1',
			added.map(({ file }) => file)
		);
		keep(
			'grim-games:workshop:downloads:v1',
			Object.fromEntries(
				added.map(({ file, item }) => [
					item,
					{ kind: 'game', version: file.version, ref: file.id, kept: true }
				])
			)
		);
	}, games);
}
