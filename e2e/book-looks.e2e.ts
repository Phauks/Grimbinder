import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { openTab } from './tabs.ts';
import { openBand, openBoardTheme } from './theme.ts';

// Choosing the look of the book and of the leather round the screen, as one (plan M241; Trevor,
// 2027-01-01, picked "B. Looks plus your own colours").

const style = (of: Locator, name: string) =>
	of.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), name);
const edge = (page: Page) => page.locator('[data-frame="edge"]');
const tray = (page: Page) => page.locator('[data-tray]');
const looks = (of: Locator) => of.getByTestId('book-looks');
const barColour = (page: Page) => page.locator('meta[name="theme-color"]').getAttribute('content');

async function choose(theme: Locator, name: string): Promise<void> {
	const look = looks(theme).getByText(name, { exact: true });
	await look.tap();
	await expect(looks(theme).getByRole('radio', { name })).toBeChecked();
}

test('a look changes the book, the bank and the whole frame, and stays', async ({ page }) => {
	await demoRoom(page);
	const panel = await openBoardTheme(page, 'Book');
	await expect(looks(panel).getByRole('radio', { name: 'Oxblood' })).toBeChecked();
	for (const tile of await looks(panel).locator('[data-part="item"]').all()) {
		const at = (await tile.boundingBox())!;
		expect(Math.min(at.width, at.height)).toBeGreaterThanOrEqual(43.5);
	}
	const colours = async () => ({
		page: await style(panel, '--surface'),
		cover: await style(panel, '--book-cover'),
		tray: await style(tray(page), 'background-color'),
		edge: await style(edge(page), 'background-color')
	});
	const seen = [await colours()];
	for (const name of ['Saddle', 'Bottle green', 'Midnight', 'Black book']) {
		await choose(panel, name);
		const now = await colours();
		// The leather is one colour, and a phone's status bar has it too.
		expect(now.tray).toBe(now.edge);
		await expect.poll(() => barColour(page)).toBe(now.edge);
		for (const [part, colour] of Object.entries(now))
			for (const before of seen) expect(colour, name).not.toBe(before[part as 'page']);
		seen.push(now);
	}
	// The one dark page: what the browser draws on it is dark too.
	expect(await style(panel, 'color-scheme')).toBe('dark');
	await page.reload();
	await expect.poll(() => style(edge(page), 'background-color')).toBe(seen.at(-1)!.edge);
	await openBoardTheme(page, 'Book');
	await choose(panel, 'Oxblood');
	expect(await colours()).toEqual(seen[0]);
});

test("a player's look is their own", async ({ page, browser }, info) => {
	// Two devices.
	test.setTimeout(60_000);
	const player = await join(browser, info.project.use, await demoRoom(page), 'Ivy');
	const before = await style(edge(page), 'background-color');
	await openTab(player, 'Theme');
	const panel = player.getByTestId('theme-panel');
	await openBand(panel, 'Book');
	await choose(panel, 'Midnight');
	expect(await style(edge(player), 'background-color')).not.toBe(before);
	expect(await style(edge(page), 'background-color')).toBe(before);
	await player.context().close();
});

test('your own colours follow, warn when they clash, and are saved in a theme', async ({
	page
}) => {
	await demoRoom(page);
	const panel = await openBoardTheme(page, 'Book');
	const plain = await style(edge(page), 'background-color');
	const color = (name: string) => panel.getByLabel(name, { exact: true });
	const save = panel
		.locator('.collapsible', { has: page.getByTestId('book-looks') })
		.getByRole('button', { name: 'Save theme' });
	await expect(save).toBeDisabled();

	await color('Cover').fill('#f2c9d8');
	await expect.poll(() => style(edge(page), 'background-color')).toBe('rgb(242, 201, 216)');
	expect(await style(tray(page), 'background-color')).toBe('rgb(242, 201, 216)');
	// Each look keeps its own changes.
	await choose(panel, 'Midnight');
	expect(await style(edge(page), 'background-color')).not.toBe('rgb(242, 201, 216)');
	await choose(panel, 'Oxblood');
	expect(await style(edge(page), 'background-color')).toBe('rgb(242, 201, 216)');

	const warning = panel.locator('[data-search-label="Ink"]').getByRole('button', {
		name: 'Low contrast'
	});
	await expect(warning).toBeHidden();
	await color('Ink').fill('#c8b898');
	await expect(warning).toBeVisible();
	await panel
		.locator('[data-search-label="Ink"]')
		.getByRole('button', { name: 'Reset to default' })
		.tap();
	await expect(warning).toBeHidden();

	await save.tap();
	const naming = page.getByRole('dialog', { name: 'Save theme' });
	await naming.getByRole('textbox', { name: 'Name' }).fill('Rose');
	await naming.getByRole('button', { name: /^(Save|Confirm)$/ }).tap();
	await expect(naming).toBeHidden();
	// The theme brings it now, so nothing here is the person's own.
	await expect(save).toBeDisabled();
	expect(await style(edge(page), 'background-color')).toBe('rgb(242, 201, 216)');
	await openBand(panel, 'Colours');
	await panel.getByRole('radio', { name: 'Grimoire' }).locator('xpath=..').tap();
	await expect.poll(() => style(edge(page), 'background-color')).toBe(plain);
});
