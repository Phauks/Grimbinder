import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';

// A game's sidebar as an old ledger with ribbon tabs (plan M224; Trevor, 2026-12-31: "if the
// right sidebar looked more like a book, and the buttons were tabs").

const LAPTOP = {
	viewport: { width: 1440, height: 900 },
	isMobile: false,
	hasTouch: false,
	deviceScaleFactor: 1
};
const pane = (page: Page) => page.getByTestId('storyteller-pane');
const box = async (of: Locator) => (await of.boundingBox())!;
const token = (of: Locator, name: string) =>
	of.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), name);
const background = (of: Locator) => of.evaluate((el) => getComputedStyle(el).backgroundColor);

async function openDay(page: Page): Promise<void> {
	await demoRoom(page);
	const day = page.getByRole('tab', { name: /^Day/ }).first();
	if (!(await day.isVisible())) await page.getByRole('tab', { name: 'Game', exact: true }).tap();
	await day.click();
}

/** Every view's tab can be pressed, is big enough to, and is clear of the day's counts. */
async function expectClearTabs(page: Page): Promise<void> {
	const counts = await box(pane(page).locator(':scope > .head'));
	const tabs = await pane(page).getByRole('tab').all();
	expect(tabs.length).toBeGreaterThan(3);
	for (const tab of tabs) {
		const at = await box(tab);
		expect(Math.min(at.width, at.height)).toBeGreaterThanOrEqual(43.5);
		const beside = at.x >= counts.x + counts.width - 1 || at.x + at.width <= counts.x + 1;
		expect(beside || at.y >= counts.y + counts.height - 1).toBe(true);
	}
	await tabs[1].click();
	await expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
}

test('its tabs stand clear on a phone and a tablet, and its lists are paper', async ({ page }) => {
	await openDay(page);
	await expectClearTabs(page);
	await page
		.getByRole('tab', { name: /^History/ })
		.first()
		.click();
	const list = pane(page).getByRole('combobox').first();
	await list.click();
	const open = page.getByRole('listbox').first();
	await expect(open).toBeVisible();
	expect(await token(open, '--surface')).toBe(await token(pane(page), '--surface'));
});

// Trevor (2027-01-01): "Cut off top of bluffs". The open tab's foot is drawn over the page's top
// edge, so a view starts under it, and it stays within the page's sides.
test('its open tab cuts nothing off the view under it', async ({ page }, info) => {
	await openDay(page);
	const phone = info.project.name === 'phone';
	for (const subject of phone ? ['Game', 'More'] : [undefined]) {
		if (subject) await page.getByRole('tab', { name: subject, exact: true }).tap();
		for (const tab of await pane(page).getByRole('tab').all()) {
			await tab.click();
			await expect(tab).toHaveAttribute('aria-selected', 'true');
			const name = await tab.innerText();
			const gaps = () =>
				pane(page).evaluate((el) => {
					const tab = el.querySelector('[role="tab"][data-selected]')!;
					const foot = getComputedStyle(tab, '::before');
					const at = tab.getBoundingClientRect();
					const view = el.querySelector('[role="tabpanel"]:not([hidden])')!;
					const page = view.getBoundingClientRect();
					// Tucked behind a second row of tabs, it has no foot.
					if (foot.display === 'none') return { above: page.top - at.bottom, left: 0, right: 0 };
					const top = page.top + parseFloat(getComputedStyle(view).paddingTop);
					return {
						above: top - (at.bottom - parseFloat(foot.bottom)),
						left: at.left + parseFloat(foot.left) - page.left,
						right: page.right - (at.right - parseFloat(foot.right))
					};
				});
			await expect.poll(async () => (await gaps()).above, name).toBeGreaterThan(0);
			const { left, right } = await gaps();
			expect(Math.min(left, right), name).toBeGreaterThanOrEqual(-0.1);
		}
	}
});

// Trevor (2026-12-31): "Space above needs to be filled". The cover meets what is over it, and on the
// Storyteller's phone runs on behind the status bar, whose colour follows it.
test('its cover leaves no gap above it', async ({ page, browser }, info) => {
	const code = await demoRoom(page);
	const barColour = () => page.locator('meta[name="theme-color"]').getAttribute('content');
	const surface = await barColour();
	const coverTop = (of: Locator) =>
		of.evaluate((el) => {
			const host = el.parentElement!.getBoundingClientRect().top;
			return (
				el.getBoundingClientRect().top + parseFloat(getComputedStyle(el, '::before').top) - host
			);
		});
	const phone = info.project.name === 'phone';
	if (phone) await page.getByRole('tab', { name: 'Game', exact: true }).tap();
	expect(await coverTop(pane(page))).toBeCloseTo(0, 0);
	if (!phone) return;
	// Playwright has no status bar, so one is made up.
	await page.addStyleTag({ content: ':root { --app-top: 3rem !important; }' });
	const edge = await box(pane(page).locator('.top-edge'));
	expect(edge).toMatchObject({ x: 0, y: 0, width: page.viewportSize()!.width });
	expect(edge.height).toBeCloseTo((await box(page.getByTestId('pane-over'))).y, 0);
	expect(await barColour()).toBe(await background(pane(page).locator('.top-edge')));
	await page.getByRole('tab', { name: 'Grim', exact: true }).tap();
	await expect.poll(barColour).toBe(surface);

	// A player's has the toolbar over it, which keeps the theme's colour.
	const player = await join(browser, info.project.use, code, 'Ivy');
	await player.getByRole('tab', { name: 'More', exact: true }).tap();
	const theirs = player.getByTestId('player-pane');
	expect(await coverTop(theirs)).toBeCloseTo(0, 0);
	await expect(theirs.locator('.top-edge')).toHaveCount(0);
	await player.context().close();
});

test.describe('on a laptop', () => {
	test.use(LAPTOP);
	test.beforeEach(() => {
		test.skip(test.info().project.name !== 'tablet', 'one laptop run is enough');
	});

	test('a view taken out of it is its facing page', async ({ page }) => {
		await openDay(page);
		await expectClearTabs(page);
		await page.evaluate(() => {
			const arrangement = { version: 2, left: [], right: [[['night']], [['sidebar']]] };
			localStorage.setItem('grim-games:panels:storyteller', JSON.stringify(arrangement));
		});
		await page.reload();
		const night = page.locator('[data-panel="night"]');
		await expect(night.getByRole('heading', { name: 'Night', exact: true })).toBeVisible();
		const left = await box(night);
		const right = await box(page.locator('[data-panel="sidebar"]'));
		expect(Math.abs(left.x + left.width - right.x)).toBeLessThanOrEqual(1);
	});

	test('a dialog opened from it keeps the app’s own colours', async ({ page }) => {
		await openDay(page);
		await page.getByRole('tab', { name: /^Session/ }).click();
		await pane(page).getByRole('button', { name: 'Add rule' }).click();
		const dialog = page.getByRole('dialog').first();
		await expect(dialog).toBeVisible();
		expect(await background(dialog)).not.toBe(await token(pane(page), '--surface'));
		expect(await token(dialog, '--surface')).not.toBe(await token(pane(page), '--surface'));
	});
});
