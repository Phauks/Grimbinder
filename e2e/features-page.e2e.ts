import { openTab } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { goTo } from './shell.ts';

// The Features page (plan M95, Trevor 2026-12-16: "one page people can go to to see all the
// features"; M169, 2026-12-23, option A): the app's parts in eight groups with a search, and the
// real app showing the one picked with a gold ring round it, beside the list on a computer and
// in a sheet on a phone or an upright tablet. The demo game is Last Orders under way, eight
// players, day 2 (src/lib/core/demo/demo-game.ts).

/**
 * The page builds both demo games, then boots the whole app a second time in its frame:
 * about 2.5 s on a quiet machine (measured 2026-12-17), longer on a busy CI runner.
 */
const DEMO_LOAD = 15_000;

const frameOf = (page: Page) => page.getByTestId('showcase-frame').locator('iframe').contentFrame();

const row = (page: Page, id: string) => page.locator(`[data-showcase="${id}"]`);
const ring = (page: Page) => page.locator('[data-testid="feature-ring"][data-shown]');

/** Opens a feature found by its name, whatever group it is in. */
async function pick(page: Page, name: string, id: string) {
	const sheet = page.getByRole('dialog');
	if (await sheet.isVisible()) {
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
	}
	await page.getByRole('searchbox', { name: 'Search features' }).fill(name);
	await row(page, id).tap();
}

/** The page on a phone, with the demo game open in the sheet. */
async function openGrimoire(page: Page) {
	await page.goto('/features');
	await row(page, 'grimoire').tap();
	await expect(frameOf(page).getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });
}

test('a feature opens in a sheet, in the demo game under way', async ({ page }) => {
	await page.goto('/features');
	await expect(page.getByRole('heading', { name: 'Features', level: 1 })).toBeVisible();
	// Counted from the list on show, so a new feature in the group doesn't change the test.
	await expect(row(page, 'day-timer')).toBeVisible();
	const listed = await page
		.locator('[data-showcase]')
		.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-showcase')));
	const place = listed.indexOf('day-timer') + 1;
	await row(page, 'day-timer').tap();
	const sheet = page.getByRole('dialog', { name: 'Day timer' });
	await expect(sheet).toBeVisible();
	await expect(frameOf(page).getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });
	await expect(frameOf(page).getByText('Hal', { exact: true }).first()).toBeAttached();
	// The timer is ringed, and the arrows and the way on are on screen under the app.
	await expect(ring(page)).toBeVisible();
	await expect(sheet.getByTestId('showcase-place')).toHaveText(`${place} of ${listed.length}`);
	await expect(sheet.getByTestId('showcase-open')).toBeInViewport({ ratio: 1 });

	// Using the app in the sheet keeps the sheet.
	await frameOf(page).getByRole('button', { name: 'Script', exact: true }).tap();
	await expect(frameOf(page).getByRole('dialog')).toBeVisible();
	await expect(ring(page)).toHaveCount(0);
	await page.waitForTimeout(500);
	await expect(sheet).toBeVisible();

	await sheet.getByRole('button', { name: 'Next feature' }).tap();
	await expect(page.getByRole('dialog', { name: 'Votes' })).toBeVisible();
	await expect(page.getByTestId('showcase-place')).toHaveText(`${place + 1} of ${listed.length}`);
});

test('groups and the search list what there is', async ({ page }) => {
	await page.goto('/features');
	await expect(row(page, 'night')).toBeVisible();
	await page.getByTestId('showcase-group').tap();
	await page.getByRole('option', { name: 'Online and calls' }).tap();
	await expect(row(page, 'captions')).toBeVisible();
	await expect(row(page, 'night')).toHaveCount(0);

	const search = page.getByRole('searchbox', { name: 'Search features' });
	await search.fill('laurel');
	await expect(row(page, 'laurels')).toContainText('Look');
	await expect(row(page, 'captions')).toHaveCount(0);
	await search.fill('zzzz');
	await expect(
		page.getByTestId('showcase-list').getByText('No matches', { exact: true })
	).toBeVisible();
});

test('each row shows its place: a view of the game, the ended game, or a page', async ({
	page
}) => {
	await openGrimoire(page);
	const frame = frameOf(page);

	await pick(page, 'Night order', 'night');
	await expect(frame.getByText('Other nights').first()).toBeVisible({ timeout: DEMO_LOAD });

	await pick(page, 'Game over', 'over');
	await expect(frame.getByTestId('game-over')).toBeVisible({ timeout: DEMO_LOAD });

	// The menu's You group, which the frame once refused, leaving the page before on show.
	await pick(page, 'Your games', 'games-history');
	await expect(frame.getByRole('heading', { name: 'History', level: 1 })).toBeVisible({
		timeout: DEMO_LOAD
	});

	// Made-up posts, not the real forum's.
	await pick(page, 'Forum', 'forum');
	await expect(frame.getByText('Welcome to the forum')).toBeVisible({ timeout: DEMO_LOAD });
});

// The made-up call goes with the view that shows it: leaving Players once took the page with it.
test('the demo game goes from Players, with its call, to a view without one', async ({ page }) => {
	await openGrimoire(page);
	const frame = frameOf(page);
	await frame.getByRole('tab', { name: 'Players' }).first().tap();
	await expect(frame.getByTestId('call-face').first()).toBeAttached({ timeout: DEMO_LOAD });
	await openTab(frame.locator('body'), 'Transcript');
	await expect(frame.getByRole('tab', { name: 'Transcript' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await expect(frame.getByTestId('call-face')).toHaveCount(0);
	await expect(frame.getByTestId('seat')).toHaveCount(8);
	await expect(frame.getByText('Something went wrong')).toHaveCount(0);
});

// Plan M187 (Trevor, 2026-12-24, "Replay only").
test('a finished game goes back and forward by whole nights and days', async ({ page }) => {
	await openGrimoire(page);
	await pick(page, 'Replay', 'replay');
	const steps = frameOf(page).getByTestId('history-strip');
	await expect(steps).toBeVisible({ timeout: DEMO_LOAD });
	const stage = steps.locator('.stage');
	const back = steps.getByRole('button', { name: 'Previous night or day' });
	const forward = steps.getByRole('button', { name: 'Next night or day' });
	await expect(forward).toBeDisabled();
	const last = (await stage.textContent())!;
	expect(last).toMatch(/^(Night|Day) \d+$/);

	// Every press is another night or day, down to Setup, with its last change on the board.
	const seen = [last];
	while (await back.isEnabled()) {
		await back.tap();
		await expect(stage).not.toHaveText(seen.at(-1)!);
		seen.push((await stage.textContent())!);
	}
	expect(new Set(seen).size).toBe(seen.length);
	expect(seen.slice(-4)).toEqual(['Night 2', 'Day 1', 'Night 1', 'Setup']);

	// From partway through a night, Next goes to that night's end first.
	await forward.tap();
	await expect(stage).toHaveText('Night 1');
	const end = (await steps.locator('.count').textContent())!;
	await steps.getByRole('button', { name: 'Previous change' }).tap();
	await expect(stage).toHaveText('Night 1');
	await forward.tap();
	await expect(steps.locator('.count')).toHaveText(end);
});

test('a part of the game opens at its view after a page', async ({ page }) => {
	await page.goto('/features');
	await pick(page, 'Info tokens', 'info-tokens');
	const frame = frameOf(page);
	await expect(frame.getByRole('heading', { name: 'Info tokens', level: 1 })).toBeVisible({
		timeout: DEMO_LOAD
	});
	await pick(page, 'Fonts and spacing', 'reading');
	await expect(frame.getByTestId('theme-panel')).toBeVisible({ timeout: DEMO_LOAD });
	await expect(ring(page)).toBeVisible();
});

test('Open leaves for the page, and the page is as it was on the way back', async ({ page }) => {
	await page.goto('/features');
	await pick(page, 'Info tokens', 'info-tokens');
	await page.getByTestId('showcase-open').tap();
	await expect(page).toHaveURL(/\/info-tokens$/);
	await page.goBack();
	await expect(row(page, 'info-tokens')).toBeVisible();
});

test.describe('on a computer', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test('the list and the app are side by side, the feature ringed', async ({ page }) => {
		await page.goto('/features');
		const frame = frameOf(page);
		await expect(frame.getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });
		await expect(row(page, 'grimoire')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('showcase-frame')).toBeInViewport({ ratio: 1 });
		await expect(page.getByTestId('showcase-open')).toBeInViewport({ ratio: 1 });
		await expect(page.getByTestId('showcase-open')).toHaveText('New game');

		// The app and the buttons never move, however long a feature's words are.
		const before = await page.getByTestId('showcase-frame').boundingBox();
		await row(page, 'towns').tap();
		await expect(frame.getByRole('heading', { name: 'New game', level: 1 })).toBeVisible();
		await expect(ring(page)).toBeVisible();
		expect(await page.getByTestId('showcase-frame').boundingBox()).toEqual(before);

		await page.getByRole('tab', { name: 'Online' }).tap();
		await row(page, 'captions').tap();
		await expect(frame.getByTestId('call-setup-open')).toBeVisible();
		await expect(ring(page)).toBeVisible();

		// The sample call has someone on a slow connection, so the signal bars are there to see.
		await row(page, 'slow-connection').tap();
		await expect(frame.getByTestId('signal-bars').first()).toBeVisible();
		await expect(ring(page)).toBeVisible();
	});
});

test('the demo games stay out of the games to resume and History', async ({ page }) => {
	await openGrimoire(page);
	// Each list says None once it has read this device's games (not just before it has).
	await page.goto('/join-game');
	const saved = page.getByRole('region', { name: 'Saved games' });
	await expect(saved.getByText('No games', { exact: true })).toBeVisible();
	await expect(saved.getByRole('link')).toHaveCount(0);
	await page.goto('/history');
	const past = page.getByRole('region', { name: 'Games' });
	await expect(past.getByText('No games', { exact: true })).toBeVisible();
	await expect(past.getByRole('link')).toHaveCount(0);
});

test('the demo game never opens a room anyone could join', async ({ page }) => {
	// Trevor, 2026-12-17: "the features room should not open a durable object that ppl can join".
	const opened: string[] = [];
	page.on('request', (r) => {
		if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/rooms') opened.push(r.url());
	});
	await openGrimoire(page);
	const frame = frameOf(page);
	await frame.getByRole('button', { name: 'Share' }).tap();
	await expect(frame.getByText(/This game has no room/).first()).toBeVisible();
	await expect(frame.getByTestId('board-room-code')).not.toContainText(/[0-9]{3} [0-9]{3}/);
	expect(opened).toEqual([]);
});

test('the menu leads to it, and Home has no button for it', async ({ page }) => {
	// Trevor, 2026-12-17: "features should not have a button under new game".
	await page.goto('/');
	await expect(page.getByRole('main').getByRole('link', { name: 'Features' })).toHaveCount(0);
	await goTo(page, 'Help', 'Features');
	await expect(page).toHaveURL(/\/features$/);
});
