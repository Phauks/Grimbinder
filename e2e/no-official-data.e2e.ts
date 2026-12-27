import { expect, test } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { chooseCollection, chooseGame, chooseScript, toBoard } from './new-game.ts';
import { choose } from './night-two.ts';
import { plainRoutes } from './routes.ts';
import { withoutOfficialData } from './without-official-data.ts';

// The app works with no official characters at all (Trevor, 2026-12-22: "We are in the process
// of removing BOTC content"). Its data files are served empty here; the engine is checked the
// same way in src/lib/core/testing/no-official-data.test.ts.

// Spread over a few tests, so they run side by side.
const PARTS = 8;
for (let part = 0; part < PARTS; part++) {
	test(`every page opens (${part + 1} of ${PARTS})`, async ({ page }) => {
		const errors = await withoutOfficialData(page);
		for (const path of plainRoutes().filter((_, i) => i % PARTS === part)) {
			await page.goto(path);
			// The sign-in page covers one that needs an account, which stays loaded behind it.
			await expect(page.locator('main:visible').first(), path).toBeVisible();
		}
		expect(errors).toEqual([]);
	});
}

test('a game with its own characters is set up and dealt', async ({ page }) => {
	const errors = await withoutOfficialData(page);
	await addGameFiles(page, 'bar-the-doors');
	await page.goto('/new');
	await chooseGame(page, 'Bar the Doors');
	await chooseCollection(page, 'Bar the Doors');
	await chooseScript(page, 'Bar the Doors');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await toBoard(page);
	await choose(page, 1, 'Seer');
	await choose(page, 2, 'Werewolf');
	expect(errors).toEqual([]);
});
