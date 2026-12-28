import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';

// The bar along a phone's bottom covers nothing (Trevor, 2026-12-23: "Scrolled all the way down
// but button overlaps", "Controls and navigation overlapped"). His phone laid its screens out
// 65px taller than its window, which Playwright's never does, so these tests give the app's
// styles a 100dvh that much too tall (ui/screen-height.ts).

const TOO_TALL = 65;

test.skip(({ viewport }) => (viewport?.width ?? 0) > 600, 'only a phone has the bar');

test.beforeEach(async ({ page }) => {
	await page.route(/\.(css|js)$/, async (route) => {
		const reply = await route.fetch();
		const body = (await reply.text()).replaceAll('100dvh', `calc(100dvh + ${TOO_TALL}px)`);
		await route.fulfill({ response: reply, body });
	});
});

// A file still loading when a test ends is let go, rather than failing it.
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

async function startGame(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

/** Where the bar starts, on the screen. */
async function barTop(page: Page): Promise<number> {
	const bar = (await page.getByTestId('pane-bar').boundingBox())!;
	expect(bar.y + bar.height).toBeCloseTo(page.viewportSize()!.height, 0);
	return bar.y;
}

test('the reminder bank ends above the bar', async ({ page }) => {
	await startGame(page);
	const bank = page.locator('[data-tray]');
	await expect(bank).toBeVisible();
	const top = await barTop(page);
	await expect
		.poll(async () => {
			const box = (await bank.boundingBox())!;
			return box.y + box.height;
		})
		.toBeLessThanOrEqual(top);
});

test("each of the pane's views scrolls to its end above the bar", async ({ page }) => {
	await startGame(page);
	const views = [
		'Day',
		'Night',
		'Bluffs',
		'History',
		'Players',
		'Chat',
		'Call',
		'Notes',
		'Seats',
		'Sounds',
		'Theme',
		'Session'
	] as const;
	for (const view of views) {
		await openPane(page, view);
		const top = await barTop(page);
		const over = page.getByTestId('pane-over');
		const box = (await over.boundingBox())!;
		expect(box.y + box.height, view).toBeLessThanOrEqual(top + 1);
	}
});

test('the last choice in Call is whole once scrolled to, clear of the bar', async ({ page }) => {
	await startGame(page);
	const pane = await openPane(page, 'Call');
	const last = pane.getByText('Big faces', { exact: true });
	const top = await barTop(page);
	// To the end of the scroll box, as a finger does; scrollIntoView stops at the words.
	await last.evaluate((words) => {
		let box = words.parentElement!;
		while (box.scrollHeight <= box.clientHeight || getComputedStyle(box).overflowY !== 'auto')
			box = box.parentElement!;
		box.scrollTop = box.scrollHeight;
	});
	const choice = (await pane.getByRole('radiogroup').last().boundingBox())!;
	expect(choice.y + choice.height).toBeLessThanOrEqual(top - 8);
});
