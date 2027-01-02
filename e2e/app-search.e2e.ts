import { expect, test, type Page } from '@playwright/test';

// The search on every page's bar (Trevor, 2026-12-28: "just an icon, which when you click opens
// the search functionality. Allows maintaining one row").
const icon = (page: Page) => page.getByTestId('app-search-open').getByRole('button');
const field = (page: Page) => page.getByTestId('app-search-field');
const results = (page: Page) => page.getByTestId('app-search-results');
const group = (page: Page, name: string) => results(page).getByRole('region', { name });

test('the icon opens a search of the whole app, and closing it brings the page back', async ({
	page
}, testInfo) => {
	const phone = testInfo.project.name === 'phone';
	await page.goto('/library');
	const bar = page.getByTestId('page-bar');
	const height = (await bar.boundingBox())!.height;
	const circle = (await icon(page).boundingBox())!;
	await icon(page).tap();
	await expect(field(page)).toBeFocused();
	if (phone) {
		await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible();
	} else {
		// The box's round end is where the icon's circle was.
		const box = (await page.getByTestId('page-bar').locator('.search-field').boundingBox())!;
		expect(box.x + box.width).toBeCloseTo(circle.x + circle.width, 0);
		expect(box.y).toBeCloseTo(circle.y, 0);
		expect(box.height).toBeCloseTo(circle.height, 0);
		// Over the page's own controls, which wait underneath in the same row.
		expect((await bar.boundingBox())!.height).toBeCloseTo(height, 0);
		await expect(page.getByTestId('page-actions')).toHaveAttribute('inert');
	}

	await field(page).fill('background');
	await expect(group(page, 'Pages').getByRole('link')).toContainText(['Background Builder']);
	await expect(group(page, 'Settings').getByRole('button').first()).toBeVisible();
	await expect(group(page, 'Help')).toBeVisible();
	// Settings are read for it off the page: drawn on it, they held up the first letter typed.
	await expect(page.locator('[data-setting]')).toHaveCount(0);
	await field(page).fill('zzqx');
	await expect(results(page)).toHaveText('No matches');

	await page.keyboard.press('Escape');
	if (phone && (await field(page).isVisible())) await page.keyboard.press('Escape');
	await expect(field(page)).toHaveCount(0);
	await expect(page.getByTestId('page-actions')).not.toHaveAttribute('inert');
	await expect(page).toHaveURL(/\/library$/);
});

test('a result opens: a page, a setting over the page, and an answer', async ({ page }) => {
	await page.goto('/library');
	await icon(page).tap();
	await field(page).fill('roadmap');
	await group(page, 'Pages').getByRole('link', { name: 'Roadmap' }).tap();
	await expect(page.getByRole('heading', { level: 1, name: 'Roadmap' })).toBeVisible();
	await expect(field(page)).toHaveCount(0);

	await icon(page).tap();
	await field(page).fill('text size');
	await group(page, 'Settings').getByRole('button', { name: 'Text size' }).first().tap();
	await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
	await expect(field(page)).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('heading', { level: 1, name: 'Roadmap' })).toBeVisible();

	// An FAQ answer is brought into view on its page.
	await icon(page).tap();
	const question = 'Where are my games kept?';
	await field(page).fill('games kept');
	const answer = group(page, 'Help').getByRole('link', { name: question });
	await answer.tap();
	await expect(page.getByRole('heading', { level: 1, name: 'FAQ' })).toBeVisible();
	await expect(page.getByText(question, { exact: true }).first()).toBeInViewport();
});

test('on a laptop "/" opens it, the arrow keys choose and Enter opens', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name === 'phone', 'A laptop is the same on both projects');
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/about');
	await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();
	await page.keyboard.press('/');
	await expect(field(page)).toBeFocused();
	await expect(field(page)).toHaveValue('');
	await page.keyboard.type('builder');
	const rows = group(page, 'Pages').getByRole('link');
	await expect(rows.nth(1)).toBeVisible();
	await expect(rows.first()).toHaveAttribute('data-active');
	const second = (await rows.nth(1).locator('.name').textContent())!;
	await page.keyboard.press('ArrowDown');
	await expect(rows.nth(1)).toHaveAttribute('data-active');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { level: 1, name: second })).toBeVisible();

	// Esc closes it and goes back to the icon; a press beside it closes it too.
	await icon(page).click();
	await page.keyboard.press('Escape');
	await expect(icon(page)).toBeFocused();
	await icon(page).click();
	await page.mouse.click(700, 700);
	await expect(field(page)).toHaveCount(0);
});

test("the Workshop's Search has it open already, and Enter lists the words there", async ({
	page
}) => {
	await page.goto('/workshop/search');
	await expect(page.getByRole('searchbox')).toHaveCount(1);
	await expect(page.getByTestId('app-search-open')).toHaveCount(0);
	await field(page).fill('library');
	await expect(group(page, 'Pages')).toBeVisible();
	// Nothing found reaches past the screen's edges.
	const box = (await results(page).boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
	await field(page).press('Enter');
	await expect(results(page)).toHaveCount(0);
	await expect(field(page)).toHaveValue('library');
	await expect(page).toHaveURL(/\/workshop\/search/);
});
