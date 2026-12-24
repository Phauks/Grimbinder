import { expect, test, type Page } from '@playwright/test';
import { demoRoom } from './demo-room.ts';
import { newNoteRow, noteText } from './notes.ts';

// The game's pane in a window of its own, for a second screen (Trevor, 2026-12-23: "pop out the
// right sidebar as a separate screen"; 2026-12-24, picked "A: The whole sidebar").

const LAPTOP = {
	viewport: { width: 1440, height: 900 },
	isMobile: false,
	hasTouch: false,
	deviceScaleFactor: 1,
	userAgent:
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
};
const button = (page: Page) => page.getByTestId('pane-window-button');

/** Presses the button and returns the pane's window. */
async function popOut(page: Page): Promise<Page> {
	const opened = page.waitForEvent('popup');
	await button(page).click();
	const own = await opened;
	await expect(own.getByTestId('pane-window')).toBeVisible();
	return own;
}

test('a phone or tablet has no second window, so no button for one', async ({ page }) => {
	await demoRoom(page);
	await expect(button(page)).toHaveCount(0);
});

test.describe('on a laptop', () => {
	test.use(LAPTOP);
	test.beforeEach(() => {
		test.skip(test.info().project.name !== 'tablet', 'one laptop run is enough');
	});

	test("the Storyteller's pane works in its own window, and comes back when it closes", async ({
		page
	}) => {
		await demoRoom(page);
		const beside = page.getByTestId('beside-pane');
		const board = page.getByRole('toolbar', { name: 'Grimoire' });
		await expect(beside).toBeVisible();
		const narrow = (await board.boundingBox())!.width;
		const own = await popOut(page);
		await expect(beside).toHaveCount(0);
		expect((await board.boundingBox())!.width).toBeGreaterThan(narrow + 300);

		// The theme and the styles came along.
		const face = (on: Page) =>
			on.evaluate(() => {
				const root = getComputedStyle(document.documentElement);
				const text = getComputedStyle(document.body);
				return [root.getPropertyValue('--surface'), text.fontFamily, text.color];
			});
		expect(await face(own)).toEqual(await face(page));

		// What is typed there is saved in the game, formatting and all.
		await own.getByRole('tab', { name: /^Notes/ }).click();
		await own.getByTestId('new-note').click();
		const words = noteText(newNoteRow(own));
		await words.click();
		await own.keyboard.type('Second screen');
		await own.keyboard.press('ControlOrMeta+a');
		await own.getByRole('button', { name: 'Bold' }).first().click();
		await expect(words.locator('b, strong')).toHaveText('Second screen');

		// A menu opens in the window it is pressed in.
		await own.getByRole('combobox').first().click();
		await expect(own.getByRole('option').first()).toBeVisible();
		await expect(page.getByRole('option')).toHaveCount(0);
		await own.keyboard.press('Escape');
		await expect(own.getByRole('option')).toHaveCount(0);

		// A seat drags on the board while the window shows Seats.
		await own.getByRole('tab', { name: /^Seats/ }).click();
		const seat = page.getByTestId('seat').first();
		const from = (await seat.boundingBox())!;
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(from.x + 220, from.y + 140, { steps: 8 });
		await page.mouse.up();
		await expect.poll(async () => (await seat.boundingBox())!.x).toBeGreaterThan(from.x + 80);

		// What the board opens itself opens over the board; Escape in the window closes it there.
		await own.getByRole('tab', { name: /^Session/ }).click();
		await own.getByRole('button', { name: 'Add rule' }).click();
		const rules = page.getByRole('dialog', { name: 'Add rule' });
		await expect(rules).toBeVisible();
		await own.keyboard.press('Escape');
		await expect(rules).toBeHidden();

		await own.close();
		await expect(beside).toBeVisible();
		await beside.getByRole('tab', { name: /^Notes/ }).click();
		await expect(beside.getByText('Second screen')).toBeVisible();
	});

	test('the window goes blank under the grim cover, and closes with the game', async ({ page }) => {
		await demoRoom(page);
		const own = await popOut(page);
		await page.getByTestId('cover-button').click();
		await expect(own.getByTestId('pane-window-cover')).toBeVisible();
		await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
		await expect(own.getByTestId('pane-window-cover')).toHaveCount(0);

		// The board's window made narrow beside it keeps the whole board, with no phone's bar.
		await page.setViewportSize({ width: 500, height: 900 });
		await expect(page.getByTestId('pane-bar')).toHaveCount(0);
		await button(page).click();
		await expect.poll(() => own.isClosed()).toBe(true);
		await expect(page.getByTestId('pane-bar')).toBeVisible();

		await page.setViewportSize(LAPTOP.viewport);
		const again = await popOut(page);
		await page.reload();
		await expect.poll(() => again.isClosed()).toBe(true);
		await expect(page.getByTestId('beside-pane')).toBeVisible();
	});

	test("a player's pane pops out too, and a blocked window says so", async ({ page, browser }) => {
		const code = await demoRoom(page);
		const player = await (await browser.newContext(LAPTOP)).newPage();
		await player.goto(`/join/${code}`);
		const own = await popOut(player);
		await expect(own.getByTestId('player-pane')).toBeVisible();
		await expect(player.getByTestId('beside-pane')).toHaveCount(0);
		await button(player).click();
		await expect.poll(() => own.isClosed()).toBe(true);
		await expect(player.getByTestId('beside-pane')).toBeVisible();

		await player.evaluate(() => (window.open = () => null));
		await button(player).click();
		await expect(player.getByText('Your browser blocked the window')).toBeVisible();
		await expect(player.getByTestId('beside-pane')).toBeVisible();
	});
});
