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
	// Answered inside the page: `page.route` turns the browser's cache off, and each page then
	// loads all its files again, three times slower (measured 2026-12-24).
	await page.addInitScript((files) => {
		const real = window.fetch;
		window.fetch = (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			const name = /\/data\/(\w+)\.json/.exec(url)?.[1];
			return name && name in files
				? Promise.resolve(Response.json(files[name]))
				: real(input, init);
		};
	}, empty);
	const errors: string[] = [];
	// None of the official files is ever fetched for real.
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (Object.keys(empty).some((file) => pathname.endsWith(`/data/${file}.json`)))
			errors.push(`${pathname} was fetched`);
	});
	page.on('pageerror', (error) => errors.push(`${new URL(page.url()).pathname}: ${error.message}`));
	return errors;
}

// Spread over a few tests, so they run side by side.
const PARTS = 4;
for (let part = 0; part < PARTS; part++) {
	test(`every page opens (${part + 1} of ${PARTS})`, async ({ page }) => {
		const errors = await withoutOfficialData(page);
		for (const path of plainRoutes().filter((_, i) => i % PARTS === part)) {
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
