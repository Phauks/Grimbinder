import { expect, test, type Page } from '@playwright/test';
import { theMenu } from './shell.ts';

// The Features page (plan M95, Trevor 2026-12-16: "one page people can go to to see all the
// features", option A): a list of the app's parts and the real app beside it (above it on a
// phone), showing a demo game under way: Trouble Brewing, eight players, day 2
// (src/lib/core/demo/demo-game.ts).

/**
 * The page builds both demo games, then boots the whole app a second time in its frame:
 * about 2.5 s on a quiet machine (measured 2026-12-17), longer on a busy CI runner.
 */
const DEMO_LOAD = 15_000;

const frameOf = (page: Page) => page.getByTestId('showcase-frame').locator('iframe').contentFrame();

async function pick(page: Page, id: string) {
	const row = page.locator(`[data-showcase="${id}"]`);
	await row.scrollIntoViewIfNeeded();
	await row.tap();
	await expect(row).toHaveAttribute('aria-pressed', 'true');
}

test('opens the demo game under way, with all eight players', async ({ page }) => {
	await page.goto('/features');
	await expect(page.getByRole('heading', { name: 'Features', level: 1 })).toBeVisible();
	const seats = frameOf(page).getByTestId('seat');
	await expect(seats).toHaveCount(8, { timeout: DEMO_LOAD });
	await expect(frameOf(page).getByText('Hal', { exact: true }).first()).toBeAttached();
	// The list and the app are both on screen, each scrolling by itself.
	await expect(page.locator('[data-showcase="grimoire"]')).toBeInViewport();
	await expect(page.getByTestId('showcase-frame')).toBeInViewport();
});

test('each row shows its place: a view of the game, the ended game, or a page', async ({
	page
}) => {
	await page.goto('/features');
	const frame = frameOf(page);
	await expect(frame.getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });

	await pick(page, 'night');
	await expect(frame.getByText('Other nights').first()).toBeVisible();

	await pick(page, 'over');
	await expect(frame.getByTestId('game-over')).toBeVisible();

	await pick(page, 'scripts');
	await expect(frame.getByRole('heading', { name: 'Search', level: 1 })).toBeVisible();

	// The menu's You group, which the frame once refused, leaving the page before on show.
	await pick(page, 'games-history');
	await expect(frame.getByRole('heading', { name: 'History', level: 1 })).toBeVisible();
	await pick(page, 'friends');
	await expect(frame.getByRole('heading', { name: 'Friends', level: 1 })).toBeVisible();

	await pick(page, 'day');
	await expect(frame.getByTestId('seat')).toHaveCount(8);
	await expect(frame.getByTestId('game-over')).toHaveCount(0);
});

test('the demo games stay out of the games to resume and History', async ({ page }) => {
	await page.goto('/features');
	await expect(frameOf(page).getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });
	// Each list says None once it has read this device's games (not just before it has).
	await page.goto('/join');
	const saved = page.getByRole('region', { name: 'Saved games' });
	await expect(saved.getByText('None', { exact: true })).toBeVisible();
	await expect(saved.getByRole('link')).toHaveCount(0);
	await page.goto('/history');
	const past = page.getByRole('region', { name: 'Games' });
	await expect(past.getByText('None', { exact: true })).toBeVisible();
	await expect(past.getByRole('link')).toHaveCount(0);
});

test('the demo game never opens a room anyone could join', async ({ page }) => {
	// Trevor, 2026-12-17: "the features room should not open a durable object that ppl can join".
	const opened: string[] = [];
	page.on('request', (r) => {
		if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/rooms') opened.push(r.url());
	});
	await page.goto('/features');
	const frame = frameOf(page);
	await expect(frame.getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });
	await frame.getByRole('button', { name: 'Share' }).tap();
	await expect(
		frame.getByText(/This game stays on this device, so it has no room/).first()
	).toBeVisible();
	await expect(frame.getByTestId('board-room-code')).not.toContainText(/[0-9]{3} [0-9]{3}/);
	expect(opened).toEqual([]);
});

test('the menu leads to it, and Home has no button for it', async ({ page }) => {
	// Trevor, 2026-12-17: "features should not have a button under new game".
	await page.goto('/');
	await expect(page.getByRole('main').getByRole('link', { name: 'Features' })).toHaveCount(0);
	const menu = await theMenu(page);
	await menu
		.getByRole('list', { name: 'App', exact: true })
		.getByRole('link', { name: 'Features' })
		.tap();
	await expect(page).toHaveURL(/\/features$/);
});
