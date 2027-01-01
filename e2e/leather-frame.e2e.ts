import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';

// The leather round a game's screen (plan M239; Trevor, 2027-01-01, picked "B. Leather all round";
// 2026-12-31, about a phone's tabs: "theming comes across").

const bar = (page: Page) => page.getByRole('toolbar').and(page.locator('[data-frame="top"]'));
const edge = (page: Page) => page.locator('[data-frame="edge"]');
const style = (of: Locator, name: string) =>
	of.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), name);
const barColour = (page: Page) => page.locator('meta[name="theme-color"]').getAttribute('content');

/** Nothing is drawn behind the words of a button on the leather, in whichever theme. */
async function expectFlatButtons(page: Page): Promise<void> {
	const buttons = await bar(page).locator('.button:visible, .icon-button:visible').all();
	expect(buttons.length).toBeGreaterThan(2);
	const ink = await style(buttons[0], 'color');
	for (const button of buttons) {
		expect(await style(button, 'background-image')).toBe('none');
		expect(await style(button, 'color')).toBe(ink);
	}
}

async function inDaylight(page: Page): Promise<void> {
	await page.evaluate(() =>
		localStorage.setItem(
			'grim-games:preferences:v1',
			JSON.stringify({ version: 1, themeId: 'daylight' })
		)
	);
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
}

test('the bar over the board is leather in every theme, and its buttons are flat', async ({
	page
}) => {
	await demoRoom(page);
	const leather = () =>
		bar(page).evaluate((el) => getComputedStyle(el, '::before').backgroundImage);
	expect(await leather()).toContain('leather');
	await expectFlatButtons(page);
	const ink = await style(bar(page).getByRole('button', { name: 'Share' }), 'color');
	await inDaylight(page);
	expect(await leather()).toContain('leather');
	await expectFlatButtons(page);
	expect(await style(bar(page).getByRole('button', { name: 'Share' }), 'color')).toBe(ink);
});

test("a phone's top and bottom stay the same from tab to tab", async ({ page, browser }, info) => {
	test.skip(info.project.name !== 'phone', 'a tablet has the sidebar beside the board');
	const code = await demoRoom(page);
	const player = await join(browser, info.project.use, code, 'Ivy');
	for (const device of [page, player]) {
		// Playwright has no status bar, so one is made up.
		await device.addStyleTag({ content: ':root { --app-top: 3rem !important; }' });
		const foot = device.locator('[data-frame="foot"]');
		const tabs = await foot.getByRole('tab').all();
		expect(tabs.length).toBeGreaterThan(3);
		const leather = await style(edge(device), 'background-color');
		const ink = await style(foot.getByRole('tab', { selected: false }).first(), 'color');
		for (const tab of tabs) {
			await tab.tap();
			await expect(tab).toHaveAttribute('aria-selected', 'true');
			const at = (await tab.boundingBox())!;
			expect(Math.min(at.width, at.height)).toBeGreaterThanOrEqual(43.5);
			// The open tab is cut from the page; the others are the bar's.
			expect(await style(tab, 'color')).not.toBe(ink);
			const top = await device.evaluate(() => {
				const over = document.elementFromPoint(innerWidth / 2, 5);
				return over?.getAttribute('data-frame');
			});
			expect(top).toBe('edge');
			expect(await barColour(device)).toBe(leather);
		}
	}
	await player.context().close();
});

test("a player's day box is leather in every theme", async ({ page, browser }, info) => {
	// Two devices, one of them loaded twice.
	test.setTimeout(60_000);
	const player = await join(browser, info.project.use, await demoRoom(page), 'Ivy');
	const box = player.getByTestId('players-status');
	const look = async () => [await style(box, 'background-color'), await style(box, 'color')];
	const dark = await look();
	const share = bar(player).getByRole('button', { name: 'Share' });
	expect(dark[0]).toBe(await style(share, 'background-color'));
	await inDaylight(player);
	await expect.poll(look).toEqual(dark);
	await player.context().close();
});

test("an ended game's history is a leaf of the book in every theme", async ({ page }) => {
	await demoRoom(page);
	const over = await page.evaluate(
		() => (JSON.parse(localStorage.getItem('grim-games:showcase:v1')!) as { over: string }).over
	);
	await page.goto(`/game/${over}`);
	const strip = page.getByTestId('history-strip');
	const paper = await style(strip, 'background-color');
	// The open tab of the book, or of the bar under it, is cut from the same page.
	const tab = page.getByRole('tab', { selected: true }).first();
	const cut = await tab.evaluate((el) => getComputedStyle(el).getPropertyValue('--surface'));
	expect(await strip.evaluate((el) => getComputedStyle(el).getPropertyValue('--surface'))).toBe(
		cut
	);
	await inDaylight(page);
	expect(await style(strip, 'background-color')).toBe(paper);
	expect(await style(strip, 'background-image')).toBe('none');
});

test('the app takes its own colour back once the game is left', async ({ page }) => {
	await demoRoom(page);
	const leather = await barColour(page);
	expect(leather).toBe(await style(edge(page), 'background-color'));
	await page.goto('/library');
	await expect.poll(() => barColour(page)).not.toBe(leather);
});
