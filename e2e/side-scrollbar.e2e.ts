import { PLAY_FIRST_ROUND } from './main-game.ts';
import { expect, test, type Page } from '@playwright/test';
import { openTab } from './tabs.ts';

// Trevor (2026-12-23): "If no touch, should add scrollbars on items that need left right nav
// (reminder tokens)". The bar goes by what is in use, so a laptop with a touchscreen has it for
// its mouse and not for a finger (ui/using-mouse.svelte.ts).

const bank = (page: Page) => page.getByRole('list', { name: 'Reminder bank' });
const bar = (page: Page) => page.getByRole('scrollbar', { name: 'Reminder bank' });
const scrolled = (page: Page) => bank(page).evaluate((el) => Math.round(el.scrollLeft));

/** A player's Grim, whose tray holds every reminder on the script. */
async function board(page: Page) {
	await page.goto(PLAY_FIRST_ROUND);
	if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await openTab(page, 'Grim');
	else await page.getByRole('tab', { name: 'Grim' }).click();
	await expect(bank(page)).toBeVisible();
	expect(await bank(page).evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
}

test('a finger swipes the reminders, with no scroll bar', async ({ page }) => {
	await board(page);
	await expect(bar(page)).toHaveCount(0);
});

test('it comes for a mouse and goes for a finger, and nothing moves', async ({ page }) => {
	await board(page);
	const places = async () => [
		await bank(page).boundingBox(),
		await bank(page).getByRole('listitem').first().boundingBox()
	];
	const before = await places();
	// The middle of the board, where a tap opens nothing.
	const { width, height } = page.viewportSize()!;
	const [x, y] = [width / 2, height / 2];
	await page.mouse.move(x, y);
	await expect(bar(page)).toBeVisible();
	expect(await places()).toEqual(before);
	await page.touchscreen.tap(x, y);
	await expect(bar(page)).toHaveCount(0);
	expect(await places()).toEqual(before);
});

test.describe('on a computer', () => {
	test.use({
		viewport: { width: 1280, height: 720 },
		isMobile: false,
		hasTouch: false,
		deviceScaleFactor: 1
	});

	test('the reminders have a scroll bar for the mouse and the keyboard', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one laptop run is enough');
		await board(page);
		// There from the start, before the mouse moves.
		await expect(bar(page)).toBeVisible();
		const box = (await bar(page).boundingBox())!;
		const middle = box.y + box.height / 2;

		// Pulled along, it takes the row with it, to its end and back.
		await page.mouse.move(box.x + 20, middle);
		await page.mouse.down();
		await page.mouse.move(box.x + 120, middle, { steps: 4 });
		const partway = await scrolled(page);
		expect(partway).toBeGreaterThan(0);
		await page.mouse.move(box.x + box.width + 50, middle, { steps: 4 });
		const end = await bank(page).evaluate((el) => el.scrollWidth - el.clientWidth);
		await expect.poll(() => scrolled(page)).toBeGreaterThanOrEqual(end - 1);
		await page.mouse.up();
		await expect(bar(page)).toHaveAttribute('aria-valuenow', '100');

		// A click beside the thumb goes a screenful towards it.
		await page.mouse.click(box.x + 3, middle);
		await expect.poll(() => scrolled(page)).toBeLessThan(end);

		await bar(page).focus();
		await page.keyboard.press('Home');
		await expect.poll(() => scrolled(page)).toBe(0);
		await page.keyboard.press('ArrowRight');
		await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
	});
});
