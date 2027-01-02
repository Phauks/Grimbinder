import { expect, test, type Locator, type Page } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { signedIn } from './friends.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';
import { post } from './shared-item.ts';

// Trevor (2026-12-23): "bit strange that the scrollbar for the left side was on the right", then
// "We need to centralize how we scroll when there are parallel components, but also allow for
// scrolling outside of those if necessary". Parts side by side are ui/layout/Columns.svelte.

/** A laptop's window, less the browser's own bars. */
const LAPTOP = { width: 1280, height: 713 };

const columns = (page: Page) =>
	page.locator('[data-side-by-side] > .column').filter({ visible: true });
const top = (box: Locator) => box.evaluate((el) => Math.round(el.scrollTop));
const middle = async (box: Locator) => {
	const at = (await box.boundingBox())!;
	return { x: at.x + at.width / 2, y: at.y + at.height / 2, right: at.x + at.width };
};
/** How far the page itself can scroll. */
const pageScroll = (page: Page) =>
	page.evaluate(() => {
		const doc = document.scrollingElement!;
		return doc.scrollHeight - doc.clientHeight;
	});
async function wheel(page: Page, at: { x: number; y: number }, by: number) {
	await page.mouse.move(at.x, at.y);
	await page.mouse.wheel(0, by);
}
/** Once a box has scrolled past `from`, and come to rest: where it is. */
async function scrolled(box: Locator, from = 0): Promise<number> {
	await expect.poll(() => top(box)).toBeGreaterThan(from);
	let last = -1;
	await expect
		.poll(async () => {
			const was = last;
			last = await top(box);
			return last === was;
		})
		.toBe(true);
	return last;
}
async function buildTheBag(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	await expect(
		page.getByRole('checkbox', { name: 'Card Counter' }).or(page.getByText('Card Counter'))
	).not.toHaveCount(0);
}

test.describe('on a laptop', () => {
	test.beforeEach(async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'tablet', 'its own window size, so once is enough');
		await page.setViewportSize(LAPTOP);
	});

	test('Build the bag scrolls each column by itself, and never the page', async ({ page }) => {
		await buildTheBag(page);
		const left = columns(page).first();
		const right = columns(page).last();
		expect(await pageScroll(page)).toBe(0);
		// Both end above the bar along the bottom.
		const bar = (await page.getByRole('navigation', { name: 'Setup', exact: true }).boundingBox())!;
		for (const column of [left, right]) {
			const box = (await column.boundingBox())!;
			expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
		}

		await wheel(page, await middle(right), 300);
		const moved = await scrolled(right);
		expect(await top(left)).toBe(0);
		await wheel(page, await middle(left), 300);
		await scrolled(left);
		expect(await top(right)).toBe(moved);
	});

	test('the wheel works outside the columns, on the nearest one', async ({ page }) => {
		await buildTheBag(page);
		const left = columns(page).first();
		const right = columns(page).last();
		const heading = page.getByRole('heading', { level: 1 });
		const y = (await middle(heading)).y;
		await wheel(page, { x: (await middle(right)).x, y }, 200);
		const moved = await scrolled(right);
		expect(await top(left)).toBe(0);
		await wheel(page, { x: (await middle(left)).x, y }, 200);
		await scrolled(left);
		expect(await top(right)).toBe(moved);
		// The margin at the screen's edge.
		await wheel(page, { x: LAPTOP.width - 4, y: (await middle(right)).y }, 200);
		await scrolled(right, moved);
	});

	test('the keyboard scrolls the main column, or the one last clicked in', async ({ page }) => {
		await buildTheBag(page);
		const left = columns(page).first();
		const right = columns(page).last();
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		await page.keyboard.press('PageDown');
		await expect.poll(() => top(right)).toBeGreaterThan(200);
		expect(await top(left)).toBe(0);
		await page.keyboard.press('Home');
		await expect.poll(() => top(right)).toBe(0);
		await left.getByRole('heading', { name: 'Game', exact: true }).click();
		await page.keyboard.press('End');
		await expect.poll(() => top(left)).toBeGreaterThan(50);
		expect(await top(right)).toBe(0);
	});

	test('a window too short for the columns scrolls as a page', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 320 });
		await page.goto('/new-game');
		await expect(columns(page)).toHaveCount(2);
		expect(await pageScroll(page)).toBeGreaterThan(0);
		await wheel(page, { x: 700, y: 20 }, 500);
		await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(await pageScroll(page));
	});

	test('Choose game over the Room has no scroll bar for the whole window', async ({ page }) => {
		await page.addInitScript(() =>
			localStorage.setItem('grim-games-room-name', JSON.stringify('Ann'))
		);
		await page.goto('/');
		await page.getByRole('main').getByRole('link', { name: 'Create room' }).tap();
		await page.getByTestId('room-choose-game').tap();
		const dialog = page.getByRole('dialog', { name: 'Choose game' });
		await expect(dialog.getByTestId('script-preview').getByRole('listitem').first()).toBeVisible();
		const body = dialog.locator('> .body, .body').first();
		expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
		const settings = dialog.locator('.column').first();
		const card = dialog.locator('[data-testid="script-preview"] [data-column-scroll]');
		await wheel(page, await middle(settings.getByRole('heading', { name: 'Game' }).first()), 200);
		const moved = await scrolled(settings);
		expect(await top(card)).toBe(0);
		// Over the preview's own heading, its card scrolls.
		await wheel(page, await middle(dialog.getByRole('heading', { name: 'Script preview' })), 200);
		await scrolled(card);
		expect(await top(settings)).toBe(moved);
	});

	for (const [name, path] of [
		['New game', '/new-game'],
		['Script builder', '/script-builder'],
		['Character builder', '/character-builder'],
		['Game designer', '/game-designer'],
		['Character Analyzer', '/character-analyzer'],
		['a file guide', '/workshop/file-guide/script']
	] as const) {
		test(`${name} keeps the page still beside its columns`, async ({ page }) => {
			await page.goto(path);
			await expect(columns(page)).not.toHaveCount(0);
			await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
			await expect.poll(() => pageScroll(page)).toBe(0);
		});
	}

	// Trevor (2027-01-02): "workshop has weird double scrollbar inside an item in the right part".
	test('a Workshop item scrolls its own two columns, and never the page', async ({ browser }) => {
		const { page } = await signedIn(browser, 'maker');
		await page.setViewportSize(LAPTOP);
		const name = `Long Read ${Date.now().toString(36)}`;
		const file = {
			kind: 'special-rule',
			format: 2,
			id: 'long-read',
			name,
			games: [{ id: 'wildheart-last-orders', version: 1 }],
			sources: [],
			setup: { text: ['No talking at night.'] }
		};
		const { id } = await post(page, '/api/workshop/publish', {
			kind: 'special-rule',
			name,
			about: Array.from({ length: 40 }, (_, n) => `Line ${n + 1}.`).join('\n'),
			game: 'wildheart-last-orders',
			tags: [],
			notes: 'First version.',
			access: 'everyone',
			needs: [],
			ai: [],
			file,
			checksum: await workshopChecksum(file, undefined)
		});
		await page.goto(`/workshop/${id as string}`);
		await expect(page.getByText('Line 40.')).toBeAttached();
		expect(await pageScroll(page)).toBe(0);
		await expect(columns(page)).toHaveCount(2);
		const facts = columns(page).last();
		await expect(facts.getByTestId('workshop-version')).toBeAttached();
		await wheel(page, await middle(columns(page).first()), 300);
		await scrolled(columns(page).first());
		expect(await top(facts)).toBe(0);

		// One under the other, the page scrolls: Play, then the tabs, then the facts.
		await page.setViewportSize({ width: 1100, height: 713 });
		await expect(columns(page)).toHaveCount(0);
		expect(await pageScroll(page)).toBeGreaterThan(0);
		const y = async (box: Locator) => (await box.boundingBox())!.y;
		const tabs = await y(page.getByRole('tab', { name: 'Overview' }));
		expect(await y(page.getByRole('button', { name: 'Play', exact: true }))).toBeLessThan(tabs);
		expect(await y(page.getByTestId('workshop-version'))).toBeGreaterThan(tabs);
	});

	// "there was a slight area to scroll above townsfolk, ie, did not start at tip"
	test('the pane opens at the very top of the script', async ({ page }) => {
		await buildTheBag(page);
		await toBoard(page);
		await openPane(page, 'Script');
		const pane = page.getByTestId('pane-script');
		// Win Conditions is the first section since 2026-12-25; its heading is what must hold still.
		const band = pane.locator('.head').filter({ hasText: 'Win Conditions' });
		const over = async () => (await band.boundingBox())!.y - (await pane.boundingBox())!.y;
		const atRest = await over();
		await pane.evaluate((el) => el.scrollTo(0, 60));
		expect(Math.abs((await over()) - atRest)).toBeLessThanOrEqual(1);
	});
});

test('one under the other, the page scrolls them together', async ({ page }) => {
	const size = page.viewportSize()!;
	test.skip(size.width >= 1200, 'side by side');
	await page.goto('/new-game');
	await expect(page.getByTestId('script-preview')).toBeAttached();
	await expect(page.locator('[data-side-by-side]')).toHaveCount(0);
	expect(await pageScroll(page)).toBeGreaterThan(size.height / 2);
});
