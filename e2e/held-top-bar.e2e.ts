import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { addPlayers, chooseScript, createGame, toBoard } from './new-game.ts';
import { expectInRoom } from './player-status.ts';

/**
 * A game's top bar is held in place while its table scrolls under it on a short phone, and
 * nothing shows through it: the seats and the question ran over the game's name.
 */

/** Scrolls the table under the bar, and expects the bar to look as it did at rest. */
async function expectNothingShowsThrough(page: Page): Promise<void> {
	const bar = page.locator('.game-toolbar');
	await page.evaluate(() => document.fonts.ready);
	const atRest = await bar.screenshot({ animations: 'disabled' });
	const box = (await bar.boundingBox())!;
	const scroller = page.locator('.content[data-scroll]');
	const end = await scroller.evaluate((el) => el.scrollHeight - el.clientHeight);
	expect(end, 'the table is taller than its room').toBeGreaterThan(24);
	for (const part of [0.3, 0.6, 1]) {
		// In fours, whole device pixels on the tablet's 2.25 screen too, so the same bar is drawn
		// the same.
		const top = Math.floor((end * part) / 4) * 4;
		await scroller.evaluate((el, to) => el.scrollTo(0, to), top);
		await expect.poll(async () => (await bar.boundingBox())!.y).toBe(box.y);
		const scrolled = await bar.screenshot({ animations: 'disabled' });
		expect(scrolled.equals(atRest), `the bar looks the same scrolled ${part * 100}%`).toBe(true);
	}
}

test('a word game’s seats and words never show through its top bar', async ({ page }) => {
	await addGameFiles(page, 'imposter');
	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await addPlayers(page, ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('wildheart-imposter')).toBeVisible();
	await page.setViewportSize({ width: 390, height: 480 });
	await expectNothingShowsThrough(page);
});

test('a player’s grim never shows through their top bar', async ({ page, browser }, testInfo) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await page.goto(`${new URL(page.url()).pathname}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const context = await browser.newContext({
		...testInfo.project.use,
		viewport: { width: 390, height: 430 },
		// Whole device pixels: at the tablet's 2.25 a scroll redraws the same bar a sliver lower.
		deviceScaleFactor: 2
	});
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	await expect(phone.getByTestId('player-grim')).toBeVisible();
	await expectNothingShowsThrough(phone);
	await context.close();
});
