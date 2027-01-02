import { expect, test, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { openPane } from './players.ts';
import { words } from './storyteller-chat.ts';
import { openTab } from './tabs.ts';

// The game's sidebar closed to its tabs, so the board has its room (plan M248; Trevor, 2027-01-01,
// picked "A. Its tabs stay at the edge").

const LAPTOP = {
	viewport: { width: 1440, height: 900 },
	isMobile: false,
	hasTouch: false,
	deviceScaleFactor: 1,
	userAgent:
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
};
const button = (page: Page) => page.getByTestId('pane-shut');
const beside = (page: Page) => page.getByTestId('beside-pane');
const tab = (page: Page, name: string) =>
	beside(page).getByRole('tab', { name: new RegExp(`^${name}`) });
/** The open view; none while the sidebar is closed. */
const view = (page: Page) => beside(page).locator('[role="tabpanel"]:visible');
const barWidth = async (page: Page) =>
	(await page.getByRole('toolbar', { name: 'Binder' }).boundingBox())!.width;

test('a phone has no sidebar to close', async ({ page }) => {
	test.skip(test.info().project.name !== 'phone', 'a tablet has one');
	await demoRoom(page);
	await expect(button(page)).toHaveCount(0);
});

test('a tablet closes it to its tabs, either way up, and a tab opens it there', async ({
	page
}) => {
	test.skip(test.info().project.name !== 'tablet', 'a phone has no sidebar');
	await demoRoom(page);
	const upright = page.viewportSize()!;
	for (const size of [upright, { width: upright.height, height: upright.width }]) {
		await page.setViewportSize(size);
		await expect(view(page)).toHaveCount(1);
		const board = page
			.locator('.main')
			.filter({ has: page.getByRole('toolbar') })
			.first();
		const area = async () => {
			const box = (await board.boundingBox())!;
			return box.width * box.height;
		};
		const before = await area();
		await button(page).tap();
		await expect(view(page)).toHaveCount(0);
		await expect(page.getByTestId('seat').first()).toBeInViewport({ ratio: 1 });
		await expect.poll(area).toBeGreaterThan(before * 1.2);
		const notes = (await tab(page, 'Notes').boundingBox())!;
		expect(Math.min(notes.width, notes.height)).toBeGreaterThanOrEqual(44);
		await tab(page, 'Notes').tap();
		await expect(view(page)).toHaveCount(1);
		await expect(tab(page, 'Notes')).toHaveAttribute('aria-selected', 'true');
	}
});

test.describe('on a laptop', () => {
	test.use(LAPTOP);
	test.beforeEach(() => {
		test.skip(test.info().project.name !== 'tablet', 'one laptop run is enough');
	});

	test('it stays closed after a reload, and the keyboard opens it', async ({ page }) => {
		await demoRoom(page);
		const narrow = await barWidth(page);
		await button(page).click();
		await expect(button(page)).toHaveAccessibleName('Open sidebar');
		await expect.poll(() => barWidth(page)).toBeGreaterThan(narrow + 250);
		await page.reload();
		await expect(button(page)).toHaveAttribute('aria-expanded', 'false');
		await expect(view(page)).toHaveCount(0);

		// Tab comes to its first tab, arrows go along them, and only Enter opens one.
		await button(page).focus();
		const first = beside(page).getByRole('tab').first();
		const reached = () => first.evaluate((one) => one === document.activeElement);
		for (let press = 0; press < 80 && !(await reached()); press++) await page.keyboard.press('Tab');
		await expect(first).toBeFocused();
		await page.keyboard.press('ArrowDown');
		const second = beside(page).getByRole('tab').nth(1);
		await expect(second).toBeFocused();
		await expect(view(page)).toHaveCount(0);
		await page.keyboard.press('Enter');
		await expect(view(page)).toHaveCount(1);
		await expect(second).toHaveAttribute('aria-selected', 'true');
		await expect(button(page)).toHaveAccessibleName('Close sidebar');
	});

	test('a message counts on the closed Chat tab, and a half-typed one is kept', async ({
		page,
		browser
	}) => {
		test.setTimeout(60_000);
		const code = await demoRoom(page);
		const session = await openPane(page, 'Call');
		await session.getByTestId('call-switch').getByText('Chat', { exact: true }).click();
		const ann = await join(browser, test.info().project.use, code, 'Ann');
		await openTab(ann, 'Chat');
		const theirs = ann.getByTestId('chat-thread');
		await ann.locator('[data-chat="storyteller"]').tap();
		const say = async (text: string) => {
			await theirs.getByRole('textbox').fill(text);
			await theirs.getByRole('button', { name: 'Send', exact: true }).tap();
			await expect(theirs.getByRole('textbox')).toHaveValue('');
		};
		await say('First');
		await openPane(page, 'Chat');
		const count = tab(page, 'Chat').locator('.count');
		await expect(count).toBeVisible();
		const chat = beside(page).getByTestId('chat-thread');
		if (!(await chat.isVisible()))
			await beside(page).getByTestId('chat-list-item').filter({ hasText: 'Ann' }).click();
		await expect(words(chat, 'First')).toBeVisible();
		await expect(count).toBeHidden();
		await chat.getByRole('textbox').fill('Half a thou');

		await button(page).click();
		await expect(view(page)).toHaveCount(0);
		await say('Second');
		await expect(count).toHaveText('1');
		await tab(page, 'Chat').click();
		await expect(words(chat, 'Second')).toBeVisible();
		await expect(chat.getByRole('textbox')).toHaveValue('Half a thou');
		await expect(count).toBeHidden();
	});

	test('a player closes theirs too', async ({ page, browser }) => {
		const code = await demoRoom(page);
		const player = await (await browser.newContext(LAPTOP)).newPage();
		await player.goto(`/join/${code}`);
		await expect(button(player)).toBeVisible();
		await expect(player.getByTestId('player-pane-script')).toBeVisible();
		await button(player).click();
		await expect(player.getByTestId('player-pane-script')).toBeHidden();
		await player.setViewportSize({ width: 712, height: 1138 });
		await expect(player.getByText('Ana', { exact: true }).first()).toBeInViewport({ ratio: 1 });
		await expect(view(player)).toHaveCount(0);
		await tab(player, 'Notes').click();
		await expect(view(player)).toHaveCount(1);
		await expect(tab(player, 'Notes')).toHaveAttribute('aria-selected', 'true');
	});

	test('the open table shows a chosen piece in a sheet while it is closed', async ({ page }) => {
		await page.addInitScript(() =>
			localStorage.setItem('grim-games-room-name', JSON.stringify('Ann'))
		);
		await page.goto('/open-table');
		await page.getByTestId('open-table-add').click();
		const sheet = page.getByRole('dialog', { name: 'Add a piece' });
		await sheet.getByRole('textbox', { name: 'Words on it' }).fill('Ace');
		await sheet.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(sheet).toBeHidden();
		await button(page).click();
		await page.getByTestId('open-table-surface').getByRole('button', { name: 'Ace' }).click();
		await expect(page.getByRole('dialog').getByTestId('piece-actions')).toBeVisible();
	});
});
