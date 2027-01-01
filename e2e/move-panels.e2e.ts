import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom } from './demo-room.ts';

// The game's panels moved round its board on a wide screen (plan M225; Trevor, 2026-12-31:
// "Panels you can move should be first item").

const LAPTOP = {
	viewport: { width: 1440, height: 900 },
	isMobile: false,
	hasTouch: false,
	deviceScaleFactor: 1,
	userAgent:
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
};
const move = (page: Page) => page.getByTestId('move-panels');
const mover = (page: Page) => page.getByTestId('panel-mover');
const panel = (page: Page, id: string) => page.locator(`[data-panel="${id}"]`);
const chip = (page: Page, id: string) => page.locator(`[data-chip="${id}"]`);
const box = async (of: Locator) => (await of.boundingBox())!;
const done = (page: Page) => mover(page).getByRole('button', { name: 'Done' }).click();

/** Drags a panel's name to a point, by mouse. */
async function drag(page: Page, id: string, x: number, y: number) {
	const from = await box(chip(page, id));
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(x + 30, y + 30, { steps: 4 });
	await page.mouse.move(x, y);
	await page.mouse.up();
}

test('a phone or an upright tablet keeps its one pane', async ({ page }) => {
	await demoRoom(page);
	await expect(move(page)).toHaveCount(0);
});

test.describe('on a laptop', () => {
	test.use(LAPTOP);
	test.beforeEach(() => {
		test.skip(test.info().project.name !== 'tablet', 'one laptop run is enough');
	});

	test('the Storyteller drags Notes to the left, and it stays there', async ({ page }) => {
		await demoRoom(page);
		const board = page.getByRole('toolbar', { name: 'Binder' });
		const before = await box(board);
		await move(page).click();
		await drag(page, 'notes', 120, 450);
		await expect(chip(page, 'notes').getByRole('button')).toBeFocused();
		await done(page);
		await expect(move(page)).toBeFocused();

		// Beside the board, never over it, and out of the sidebar's rail.
		const notes = panel(page, 'notes');
		await expect(notes.getByTestId('game-notes')).toBeVisible();
		await expect(panel(page, 'sidebar').getByRole('tab', { name: /^Notes/ })).toHaveCount(0);
		const now = await box(board);
		const side = await box(notes);
		expect(side.x).toBe(0);
		expect(now.x).toBeGreaterThanOrEqual(side.x + side.width);
		expect(now.width).toBeLessThan(before.width);

		// Kept on this device.
		await page.reload();
		await expect(panel(page, 'notes').getByTestId('game-notes')).toBeVisible();

		// A window with no room for it has it in the sidebar, until there is room again.
		await page.setViewportSize({ width: 1100, height: 800 });
		await expect(panel(page, 'notes')).toHaveCount(0);
		await expect(panel(page, 'sidebar').getByRole('tab', { name: /^Notes/ })).toBeVisible();
		await page.setViewportSize(LAPTOP.viewport);
		await expect(panel(page, 'notes')).toBeVisible();

		// Its X puts it back, open.
		await panel(page, 'notes').getByRole('button', { name: 'Back in the sidebar' }).click();
		await expect(panel(page, 'notes')).toHaveCount(0);
		await expect(panel(page, 'sidebar').getByTestId('game-notes')).toBeVisible();
	});

	test('the keyboard moves panels too, two share a column, and Reset undoes it', async ({
		page
	}) => {
		await demoRoom(page);
		await move(page).click();
		await expect(mover(page).getByRole('button', { name: 'Done' })).toBeFocused();

		// Escape lets go of a panel being dragged, and moves nothing.
		const from = await box(chip(page, 'notes'));
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(150, 480, { steps: 4 });
		await expect(page.getByTestId('mover-zone').first()).toBeVisible();
		await page.keyboard.press('Escape');
		await page.mouse.move(120, 450);
		await expect(page.getByTestId('mover-zone')).toHaveCount(0);
		await page.mouse.up();
		await expect(panel(page, 'notes')).toHaveCount(0);

		const choose = async (id: string, place: string) => {
			await chip(page, id).getByRole('button').press('Enter');
			await page.getByRole('menuitem', { name: place }).click();
		};
		await choose('chat', 'Left of the board');
		await choose('notes', 'Below Chat');
		await choose('sidebar', 'Left of the board');
		const chat = await box(panel(page, 'chat'));
		const notes = await box(panel(page, 'notes'));
		const sidebar = await box(panel(page, 'sidebar'));
		expect(notes.x).toBe(chat.x);
		expect(Math.abs(notes.y - chat.height)).toBeLessThan(2);
		expect(sidebar.x).toBeGreaterThanOrEqual(chat.x + chat.width);
		// The board has the rest, up to the right edge.
		const board = await box(page.getByRole('toolbar', { name: 'Binder' }));
		expect(board.x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width);

		await mover(page).getByRole('button', { name: 'Reset' }).click();
		await expect(panel(page, 'chat')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(mover(page)).toHaveCount(0);
		expect((await box(panel(page, 'sidebar'))).x).toBeGreaterThan(900);
	});

	test('dragging an edge resizes a panel, and pressing it twice undoes that', async ({ page }) => {
		await demoRoom(page);
		const sidebar = panel(page, 'sidebar');
		const usual = await box(sidebar);
		const pull = async (x: number, dx: number) => {
			await page.mouse.move(x, 450);
			await page.mouse.down();
			await page.mouse.move(x + dx, 450, { steps: 4 });
			await page.mouse.up();
		};
		const width = async () => (await box(sidebar)).width;
		// In the gap beside it.
		await pull(usual.x - 8, -100);
		await expect.poll(width).toBeCloseTo(usual.width + 100, 0);
		await page.reload();
		await expect.poll(width).toBeCloseTo(usual.width + 100, 0);
		await page.mouse.dblclick(usual.x - 108, 450);
		await expect.poll(width).toBeCloseTo(usual.width, 0);

		// As far as it goes, the board keeps the room it needs.
		await pull(usual.x - 8, -900);
		await expect.poll(width).toBeGreaterThan(usual.width + 100);
		expect((await box(sidebar)).x).toBeGreaterThanOrEqual(33 * 16);
	});

	test('Move panels has grips for the keyboard, for width and for a shared column', async ({
		page
	}) => {
		await demoRoom(page);
		await move(page).click();
		for (const [id, place] of [
			['chat', 'Left of the board'],
			['notes', 'Below Chat']
		]) {
			await chip(page, id).getByRole('button').click();
			await page.getByRole('menuitem', { name: place }).click();
		}
		const width = mover(page).getByRole('separator', { name: 'Width of Chat' });
		const before = await box(panel(page, 'chat'));
		await width.press('ArrowRight');
		await expect
			.poll(async () => (await box(panel(page, 'chat'))).width)
			.toBeCloseTo(before.width + 16, 0);
		const height = mover(page).getByRole('separator', { name: 'Height of Chat' });
		await expect(height).toHaveAttribute('aria-valuenow', '50');
		await height.press('ArrowDown');
		await expect(height).toHaveAttribute('aria-valuenow', '55');
		const chat = await box(panel(page, 'chat'));
		const notes = await box(panel(page, 'notes'));
		expect(chat.height / (chat.height + notes.height)).toBeCloseTo(0.55, 2);
		expect(Math.abs(notes.y - chat.height)).toBeLessThan(2);
		// A finger has room to take hold of one.
		expect((await box(width)).width).toBeGreaterThanOrEqual(44);
		expect((await box(height)).height).toBeGreaterThanOrEqual(44);
	});

	test('a player keeps Chat beside their grim while they read the script', async ({
		page,
		browser
	}) => {
		const code = await demoRoom(page);
		const player = await (await browser.newContext(LAPTOP)).newPage();
		await player.goto(`/join/${code}`);
		await move(player).click();
		await drag(player, 'chat', 120, 450);
		await done(player);
		await expect(panel(player, 'chat').getByTestId('player-pane-chat')).toBeVisible();
		await expect(panel(player, 'sidebar').getByTestId('player-pane-script')).toBeVisible();
	});

	test('a panel stays by the board while the sidebar is in its own window', async ({ page }) => {
		await demoRoom(page);
		await move(page).click();
		await drag(page, 'notes', 120, 450);
		await done(page);
		const opened = page.waitForEvent('popup');
		await page.getByTestId('pane-window-button').click();
		const own = await opened;
		await expect(own.getByTestId('pane-window')).toBeVisible();
		await expect(panel(page, 'sidebar')).toHaveCount(0);
		await expect(panel(page, 'notes').getByTestId('game-notes')).toBeVisible();
		await expect(move(page)).toBeDisabled();
		await page.getByTestId('pane-window-button').click();
		await expect(panel(page, 'sidebar')).toBeVisible();
	});

	test("a call's videos have a panel of their own, and go back under the board", async ({
		page
	}) => {
		await demoRoom(page);
		const sidebar = panel(page, 'sidebar');
		await sidebar.getByRole('tab', { name: /^Call/ }).click();
		await sidebar.getByText('Video', { exact: true }).click();
		await sidebar.getByText('Under the board', { exact: true }).click();
		const faces = page.getByTestId('call-panel');
		const seat = page.getByTestId('seat').first();
		await expect(faces).toBeVisible();

		await move(page).click();
		await drag(page, 'videos', 120, 300);
		await done(page);
		await expect(panel(page, 'videos').getByTestId('call-panel')).toBeVisible();
		await expect(faces).toHaveCount(1);
		const videos = await box(panel(page, 'videos'));
		expect(videos.x).toBe(0);
		expect((await box(seat)).x).toBeGreaterThanOrEqual(videos.width);

		// Dropped at the board's foot, they are a row under it again.
		await move(page).click();
		const board = await box(page.getByTestId('panel-mover'));
		await drag(page, 'videos', 600, board.height - 60);
		await done(page);
		await expect(panel(page, 'videos')).toHaveCount(0);
		await expect(faces).toBeVisible();

		// Its X does the same, and so does picking a place in the Call view.
		for (const within of ['videos', 'sidebar']) {
			await move(page).click();
			await chip(page, 'videos').getByRole('button').press('Enter');
			await page.getByRole('menuitem', { name: 'Left of the board' }).click();
			await done(page);
			await expect(panel(page, 'videos')).toBeVisible();
			const back = panel(page, within);
			if (within === 'videos') await back.getByRole('button', { name: 'Under the board' }).click();
			else await back.getByText('Under the board', { exact: true }).click();
			await expect(panel(page, 'videos')).toHaveCount(0);
			await expect(faces).toBeVisible();
		}
	});

	test('panels dropped on one another are tabs of one page, and come apart again', async ({
		page
	}) => {
		await demoRoom(page);
		await move(page).click();
		await drag(page, 'notes', 120, 450);
		const page1 = await box(panel(page, 'notes'));
		await drag(page, 'chat', page1.x + page1.width / 2, 450);
		await done(page);

		// The one dropped is in front, with the other a press away.
		const shared = page.getByTestId('panel-book');
		await expect(shared).toHaveCount(1);
		await expect(shared.getByRole('tab')).toHaveText(['Notes', 'Chat']);
		await expect(shared.getByTestId('chat-panel')).toBeVisible();
		await expect(shared.getByTestId('game-notes')).toBeHidden();
		await shared.getByRole('tab', { name: 'Notes' }).click();
		await expect(shared.getByTestId('game-notes')).toBeVisible();
		await page.reload();
		await expect(shared.getByRole('tab', { name: 'Notes', selected: true })).toBeVisible();

		// The X puts back the one in front, and the other has the page to itself.
		await shared.getByRole('button', { name: 'Back in the sidebar' }).click();
		await expect(shared.getByRole('heading', { name: 'Chat' })).toBeVisible();
		await expect(panel(page, 'sidebar').getByTestId('game-notes')).toBeVisible();

		// By the keyboard too, and dragged to the foot of its own page it is a half of its own.
		await move(page).click();
		await chip(page, 'notes').getByRole('button').press('Enter');
		await page.getByRole('menuitem', { name: 'As a tab with Chat' }).click();
		await expect(shared.getByRole('tab')).toHaveCount(2);
		await drag(page, 'notes', 120, 840);
		await done(page);
		await expect(shared).toHaveCount(2);
		await expect(panel(page, 'chat')).toHaveAttribute('data-half', 'over');
		await expect(panel(page, 'notes')).toHaveAttribute('data-half', 'under');
	});
});
