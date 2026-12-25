import { expect, test, type Page } from '@playwright/test';
import { overlaps } from './boxes.ts';
import { addGameFiles } from './game-files.ts';
import { addPlayers, chooseScript, createGame, toBoard } from './new-game.ts';
import { openTab } from './tabs.ts';

// Trevor, 2026-12-23: "If space allows let's put midnight Saloon logo in active games", at the
// "Top left". It takes only the room a game's top bar has left: whole, or its two moons, or none.

/** What the bar shows of the logo, checked against every button and word beside it. */
async function logoIn(page: Page): Promise<'whole' | 'moons' | 'none' | 'overlapping'> {
	const bar = page.locator('.game-toolbar').filter({ visible: true }).first();
	const art = bar.getByTestId('game-logo').locator('svg').filter({ visible: true });
	const controls = bar.locator('button, a, h1').filter({ visible: true });
	const boxes = async () => Promise.all((await controls.all()).map((one) => one.boundingBox()));
	const beside = await boxes();
	const shown = await art.count();
	expect(shown).toBeLessThanOrEqual(1);
	if (shown === 0) return 'none';
	const logo = (await art.boundingBox())!;
	const room = (await bar.boundingBox())!;
	expect(logo.y).toBeGreaterThanOrEqual(room.y);
	expect(logo.y + logo.height).toBeLessThanOrEqual(room.y + room.height);
	// Not a check of its own: the bar settles a moment after the window's size changes, and a check
	// here would end logoAt's wait.
	if (beside.some((box) => box && overlaps(logo, box))) return 'overlapping';
	return logo.width / logo.height > 2.5 ? 'whole' : 'moons';
}

/** The logo at each window width, waiting for the bar to settle there. */
async function logoAt(page: Page, sizes: Record<number, 'whole' | 'moons' | 'none'>) {
	for (const [width, shows] of Object.entries(sizes)) {
		await page.setViewportSize({ width: Number(width), height: 800 });
		await expect.poll(() => logoIn(page), `at ${width}`).toBe(shows);
	}
}

test('the logo fills what room the top bar has, for the Storyteller and a player', async ({
	page,
	browser
}, testInfo) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	await expect(page.getByTestId('cover-button')).toBeVisible();
	await logoAt(page, { 320: 'none', 390: 'moons', 1280: 'whole', 1440: 'whole' });

	const context = await browser.newContext({ ...testInfo.project.use });
	const player = await context.newPage();
	await player.goto(`/join/${code}`);
	await openTab(player, 'Grim');
	// A phone's bar is the player's status and buttons, with no room left.
	await logoAt(player, { 390: 'none', 1280: 'whole' });
	await context.close();
});

test("a game round the table has the logo beside its name, which isn't cut for it", async ({
	page
}) => {
	await addGameFiles(page, 'imposter');
	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await addPlayers(page, ['Ana', 'Ben', 'Cat', 'Dev']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const name = page.getByRole('heading', { level: 1, name: 'Imposter' });
	await expect(name).toBeVisible();
	await logoAt(page, { 390: 'whole', 1280: 'whole' });
	expect(await name.evaluate((one) => one.scrollWidth <= one.clientWidth)).toBe(true);
});
