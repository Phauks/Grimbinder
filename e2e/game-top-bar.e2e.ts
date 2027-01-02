import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom } from './demo-room.ts';

// The top bar of a game's screen and the sidebar beside it (Trevor, 2027-01-02: one long bar with
// the name and its buttons, and "a problem with the spacing of the header with the right sidebar").

const LAPTOP = {
	viewport: { width: 1440, height: 900 },
	isMobile: false,
	hasTouch: false,
	deviceScaleFactor: 1,
	userAgent:
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
};
const box = async (of: Locator) => (await of.boundingBox())!;
const bar = (page: Page) => page.locator('.game-toolbar').filter({ visible: true });
const strip = (page: Page) => bar(page).locator('[data-frame="strip"]');
const book = (page: Page) => page.getByTestId('beside-pane').locator('[data-look="book"]');

async function openRoom(page: Page): Promise<void> {
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.goto('/room');
	await expect(page.getByTestId('room-code').first()).toHaveText(/^\s*\d{3} \d{3}\s*$/);
}

/** The bar ends where the book starts, and both start at the top of the screen. */
async function expectMeets(page: Page): Promise<void> {
	await expect
		.poll(async () => {
			const [top, side] = [await box(bar(page)), await box(book(page))];
			return Math.abs(top.x + top.width - side.x);
		})
		.toBeLessThan(1);
	expect((await box(bar(page))).y).toBe((await box(book(page))).y);
}

/** Every button is a full square, with its icon in the middle and as much room over as at the end. */
async function expectEvenStrip(page: Page): Promise<void> {
	const whole = await box(bar(page));
	const row = await box(strip(page));
	expect(Math.abs(whole.x + whole.width - (row.x + row.width) - (row.y - whole.y))).toBeLessThan(1);
	for (const button of await strip(page).getByRole('button').all()) {
		const at = await box(button);
		expect([at.width, at.height]).toEqual([44, 44]);
		const icon = await box(button.locator('svg'));
		expect(Math.abs(icon.x + icon.width / 2 - (at.x + at.width / 2))).toBeLessThan(1);
	}
}

test('the top bar runs into the sidebar beside it', async ({ page }, info) => {
	test.skip(info.project.name !== 'tablet', 'a phone has no sidebar');
	const upright = page.viewportSize()!;
	await page.setViewportSize({ width: upright.height, height: upright.width });
	await openRoom(page);
	await expectMeets(page);
	await expectEvenStrip(page);
});

test.describe('on a laptop', () => {
	test.use(LAPTOP);
	test.beforeEach(() => {
		test.skip(test.info().project.name !== 'tablet', 'one laptop run is enough');
	});

	test('the Room’s bar is one plate, and meets the sidebar open and closed', async ({ page }) => {
		await openRoom(page);
		await expectMeets(page);
		await expectEvenStrip(page);
		const long = bar(page).locator('[data-frame="long"]');
		const name = await box(long.getByRole('heading', { name: 'Room' }));
		const status = await box(page.getByTestId('room-status'));
		expect(status.x).toBeGreaterThan(name.x + name.width);
		// The last button is in the gap a panel's edge is dragged from, and still the one pressed.
		await page.getByTestId('pane-shut').click();
		await expect(page.getByTestId('pane-shut')).toHaveAttribute('aria-expanded', 'false');
		await expectMeets(page);
		await expectEvenStrip(page);
	});

	test('the Storyteller’s bar meets the sidebar too, and the screen’s edge with none', async ({
		page
	}) => {
		await demoRoom(page);
		await expectMeets(page);
		await expectEvenStrip(page);
		const opened = page.context().waitForEvent('page');
		await page.getByTestId('pane-window-button').click();
		await opened;
		await expect
			.poll(async () => {
				const top = await box(bar(page));
				return Math.round(top.x + top.width);
			})
			.toBe(1440);
	});
});
