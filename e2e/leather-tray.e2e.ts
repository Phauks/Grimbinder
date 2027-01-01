import { PLAY_FIRST_ROUND } from './main-game.ts';
import { demoRoom } from './demo-room.ts';
import { openTab } from './tabs.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';

// The reminder tray made of the book's leather, the Storyteller's and a player's (plan M239;
// Trevor, 2026-12-31: "Can any other parts of the board be themed more like the book?").

const style = (of: Locator, name: string) =>
	of.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), name);
const tray = (page: Page) => page.locator('[data-tray]');

/** Leather, and each caption a paper label on it rather than words on the grain. */
async function expectLeather(page: Page): Promise<void> {
	expect(await style(tray(page), 'background-image')).toContain('leather');
	const caption = page.getByTestId(/^bank-/).first();
	const paper = await tray(page).evaluate((el) => {
		el.style.outlineColor = 'var(--label-paper)';
		return getComputedStyle(el).outlineColor;
	});
	expect(await style(caption, 'background-color')).toBe(paper);
}

/** The light theme, whose own ink is dark. */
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

test("the Storyteller's bank is leather, and its tokens look as they do on the board", async ({
	page
}) => {
	await demoRoom(page);
	await expectLeather(page);
	const named = page.getByRole('button', { name: 'No Ability reminder' });
	const banked = named.and(page.locator('[data-tray] *'));
	const placed = named.and(page.locator(':not([data-tray] *)')).first();
	for (const name of ['color', 'background-color', 'font-family'])
		expect(await style(banked, name), name).toBe(await style(placed, name));
});

test('the answers to what it asks are filled, so no words sit on the leather', async ({ page }) => {
	await demoRoom(page);
	await inDaylight(page);
	await tray(page).getByRole('button', { name: 'Execution' }).tap();
	const ask = tray(page).getByRole('group');
	for (const button of await ask.getByRole('button').all()) {
		expect(await style(button, 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
		expect(await style(button, 'color')).toBe(await style(tray(page), 'color'));
	}
	await expect(tray(page).getByRole('list')).toBeHidden();
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(tray(page).getByRole('list')).toBeVisible();
});

test("a player's tray is the same leather, in a light theme too", async ({ page }) => {
	await page.goto(PLAY_FIRST_ROUND);
	await inDaylight(page);
	await openTab(page, 'Grim');
	await expectLeather(page);
});
