import { expect, test, type Page } from '@playwright/test';
import { chooseCollection, chooseGame, chooseScript, toBoard } from './new-game.ts';
import { choose } from './night-two.ts';
import { plainRoutes } from './routes.ts';

// The app works with no official characters at all (Trevor, 2026-12-22: "We are in the process
// of removing BOTC content"). Its data files are served empty here; the engine is checked the
// same way in src/lib/core/testing/no-official-data.test.ts.

/** Serves the official data files with nothing in them, and collects what the app throws. */
async function withoutOfficialData(page: Page): Promise<string[]> {
	const markers = ['dusk', 'minioninfo', 'demoninfo', 'dawn'];
	const empty: Record<string, unknown> = {
		roles: [],
		jinxes: [],
		nightsheet: { firstNight: markers, otherNight: markers }
	};
	for (const [file, json] of Object.entries(empty))
		await page.route(`**/data/${file}.json`, (route) => route.fulfill({ json }));
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(`${new URL(page.url()).pathname}: ${error.message}`));
	return errors;
}

// A few pages a test, so they run side by side and a new page adds a test rather than making one
// run out of time.
const PAGES_A_TEST = 5;
const paths = plainRoutes();
const parts = Math.ceil(paths.length / PAGES_A_TEST);
for (let part = 0; part < parts; part++) {
	test(`every page opens (${part + 1} of ${parts})`, async ({ page }) => {
		const errors = await withoutOfficialData(page);
		for (const path of paths.filter((_, i) => i % parts === part)) {
			await page.goto(path);
			await expect(page.locator('main').first(), path).toBeVisible();
		}
		expect(errors).toEqual([]);
	});
}

test('a game with its own characters is set up and dealt', async ({ page }) => {
	const errors = await withoutOfficialData(page);
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await toBoard(page);
	await choose(page, 1, 'Seer');
	await choose(page, 2, 'Werewolf');
	expect(errors).toEqual([]);
});
