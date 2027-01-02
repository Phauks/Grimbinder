import { playLink } from './main-game.ts';
import { expect, test, type Page } from '@playwright/test';
import { overlaps } from './boxes.ts';
import { addGameFiles } from './game-files.ts';
import { addPlayers, chooseScript, createGame, toBoard } from './new-game.ts';
import { openTab } from './tabs.ts';

// Trevor, 2026-12-23: "If space allows let's put midnight Saloon logo in active games", at the
// "Top left". It takes only the room a game's top bar has left: whole, or its two moons, or none.

/** What the bar shows of the logo, checked against every button and word beside it. */
async function logoIn(page: Page): Promise<'whole' | 'moons' | 'none' | 'over'> {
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
	// Said rather than failed, as the bar may still have been moving while it was measured.
	if (beside.some((box) => !box || overlaps(logo, box))) return 'over';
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
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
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

// Trevor, 2026-12-24: the sidebar, logo and hamburger alike on every screen.
test('the logo is the same size and in the same place in a game as in the sidebar', async ({
	page
}) => {
	await addGameFiles(page, 'imposter');
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/library');
	const sidebar = page.locator('.app-nav .logo svg');
	await expect(sidebar).toBeVisible();
	const there = (await sidebar.boundingBox())!;
	// The Room has the sidebar beside it, and the logo in its own bar once that is closed (M274).
	await page.goto('/room');
	await expect(sidebar).toBeVisible();
	await expect(page.getByTestId('game-logo')).toHaveCount(0);
	await page
		.getByRole('dialog', { name: 'Your name' })
		.getByRole('button', { name: 'Cancel' })
		.tap();
	await page.locator('.app-nav').getByRole('button', { name: 'Menu', exact: true }).tap();
	const bar = page.getByTestId('game-logo').locator('svg').filter({ visible: true });
	await expect(bar).toBeVisible();
	const here = (await bar.boundingBox())!;
	for (const side of ['x', 'y', 'width', 'height'] as const)
		expect(Math.abs(here[side] - there[side]), side).toBeLessThanOrEqual(1);

	// And on every page with no sidebar, on laptops and tablets (Trevor, 2026-12-24, picked "A:
	// Laptops and tablets"), clear of the title; a phone's titles keep the room.
	const own = page.getByTestId('page-logo').locator('svg');
	for (const [path, width] of [
		['/word-games/wildheart-imposter', 1440],
		['/library', 820]
	] as const) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto(path);
		await expect(own).toBeVisible();
		const logo = (await own.boundingBox())!;
		for (const side of ['x', 'y', 'width', 'height'] as const)
			expect(Math.abs(logo[side] - there[side]), `${path} ${side}`).toBeLessThanOrEqual(1);
		const title = (await page.locator('.title-text').boundingBox())!;
		expect(title.x).toBeGreaterThanOrEqual(logo.x + logo.width + 4);
	}
	await page.setViewportSize({ width: 390, height: 800 });
	await expect(own).toBeHidden();
	// Home's title is the logo itself, so it is there once.
	await page.setViewportSize({ width: 820, height: 900 });
	await page.goto('/');
	await expect(page.locator('main .logo svg').filter({ visible: true })).toHaveCount(1);
});

// A script's own page has the most buttons beside its title: on a small tablet the logo leaves
// before the title goes under them, and nothing moves when a button appears later.
test("the player view's title keeps its line, and the logo goes first", async ({ page }) => {
	const title = 'The Night Train West';
	for (const [width, shown] of [
		[712, false],
		[900, true]
	] as const) {
		await page.setViewportSize({ width, height: 1000 });
		await page.goto('/');
		await page.goto(playLink('first-round', title));
		const name = page.getByRole('heading', { name: title, level: 1 });
		await expect(name).toBeVisible();
		await expect(page.getByTestId('page-logo')).toBeVisible({ visible: shown });
		const print = page.getByRole('button', { name: 'Print script' });
		const middle = async (one: typeof name) => {
			const box = (await one.boundingBox())!;
			return box.y + box.height / 2;
		};
		expect(Math.abs((await middle(name)) - (await middle(print)))).toBeLessThan(8);
	}
});
