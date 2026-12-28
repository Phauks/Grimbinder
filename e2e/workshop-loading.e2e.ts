import { expect, test, type Page, type Route } from '@playwright/test';
import type { WorkshopItem, WorkshopPage } from '../src/lib/core/workshop/workshop.ts';
import { FIRST_VERSION } from '../src/lib/core/workshop/workshop-version.ts';

// A Workshop page keeps its shape while it loads, under a title that says what it is (Trevor,
// 2026-12-25: "always have the header so ppl know what the page is while it loads").

const DAY = Date.UTC(2026, 11, 25);
const item: WorkshopItem = {
	id: 'waiting001',
	kind: 'script',
	name: 'Lantern Festival',
	about: 'A script for a long winter night.',
	game: 'wildheart-last-orders',
	tags: [],
	author: 'jonah',
	version: FIRST_VERSION,
	published: DAY,
	updated: DAY,
	downloads: 3,
	favourites: 2,
	access: 'everyone',
	needs: []
};
const whole: WorkshopPage = {
	item,
	versions: [{ version: FIRST_VERSION, at: DAY, notes: '', kept: true }],
	needs: [],
	favourite: false,
	people: [],
	credited: [],
	tester: false,
	reviews: { count: 0, recommended: 0, list: [] },
	issues: { open: 0, list: [] },
	hidden: false
};

/** Answers `path` with `body` once the returned function is called, as a slow connection would. */
async function hold(page: Page, path: string, body: unknown): Promise<() => void> {
	let release = () => {};
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route(path, async (route: Route) => {
		await released;
		await route.fulfill({ json: body });
	});
	return release;
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const bars = (page: Page) => page.locator('main [data-placeholder]');

test('an item opened by its link has a title and its shape before it loads', async ({ page }) => {
	const arrive = await hold(page, `**/api/workshop/items/${item.id}`, whole);
	await page.goto(`/workshop/${item.id}`);
	await expect(heading(page)).toHaveText('Workshop item');
	await expect(page.getByRole('term').filter({ hasText: 'Author' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'About' })).toBeVisible();
	await expect(bars(page).first()).toBeAttached();
	await expect(page.getByRole('button', { name: 'Add to Library' })).toBeDisabled();
	arrive();
	await expect(heading(page)).toHaveText(item.name);
	await expect(page).toHaveTitle(new RegExp(`^${item.name}`));
	await expect(page.getByRole('button', { name: 'Add to Library' })).toBeEnabled();
	await expect(bars(page)).toHaveCount(0);
});

test('an item opened from Search shows its name and facts at once', async ({ page }) => {
	const listed = await hold(page, '**/api/workshop/items', { items: [item] });
	const arrive = await hold(page, `**/api/workshop/items/${item.id}`, whole);
	await page.goto('/workshop/search');
	await expect(heading(page)).toHaveText('Search');
	const table = page.getByTestId('workshop-table');
	await expect(table).toHaveAttribute('aria-busy', 'true');
	await expect(bars(page).first()).toBeVisible();
	listed();
	await table.getByRole('link', { name: item.name }).click();
	await expect(heading(page)).toHaveText(item.name);
	await expect(page.getByText(item.about)).toBeVisible();
	await expect(page.getByTestId('workshop-version')).toHaveText('1.0');
	await expect(page.getByRole('button', { name: 'Add to Library' })).toBeDisabled();
	const about = page.getByRole('heading', { name: 'About' });
	const before = await about.boundingBox();
	arrive();
	await expect(page.getByRole('button', { name: 'Add to Library' })).toBeEnabled();
	// Nothing moved as the rest arrived.
	expect((await about.boundingBox())?.y).toBe(before?.y);
});

test("a game's category says Game until its name is here, never its id", async ({ page }) => {
	const game = { ...item, id: 'waiting002', kind: 'game' as const, name: 'Night Ferry' };
	const listed = await hold(page, '**/api/workshop/items', { items: [game] });
	await page.goto(`/workshop/categories/${game.id}`);
	await expect(heading(page)).toHaveText('Game');
	listed();
	await expect(heading(page)).toHaveText(game.name);
});
