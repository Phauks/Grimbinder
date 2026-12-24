import { expect, test, type Page } from '@playwright/test';
import { goTo } from './shell.ts';

// The Features page (plan M95, Trevor 2026-12-16: "one page people can go to to see all the
// features"; M169, 2026-12-23, option A): the app's parts in eight groups with a search, and the
// real app showing the one picked with a gold ring round it, beside the list on a computer and
// in a sheet on a phone or an upright tablet. The demo game is Trouble Brewing under way, eight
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
		// Escape goes to the app in the frame, once something in it was tapped.
		await sheet.focus();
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
	await row(page, 'day-timer').tap();
	const sheet = page.getByRole('dialog', { name: 'Day timer' });
	await expect(sheet).toBeVisible();
	await expect(frameOf(page).getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });
	await expect(frameOf(page).getByText('Hal', { exact: true }).first()).toBeAttached();
	// The timer is ringed, and the arrows and the way on are on screen under the app.
	await expect(ring(page)).toBeVisible();
	const place = await sheet.getByTestId('showcase-place').textContent();
	const [at = 0, all] = (place?.match(/\d+/g) ?? []).map(Number);
	expect(place?.trim()).toBe(`${at} of ${all}`);
	await expect(sheet.getByTestId('showcase-open')).toBeInViewport({ ratio: 1 });

	// Using the app in the sheet keeps the sheet.
	await frameOf(page).getByRole('button', { name: 'Script', exact: true }).tap();
	await expect(frameOf(page).getByRole('dialog')).toBeVisible();
	await expect(ring(page)).toHaveCount(0);
	await page.waitForTimeout(500);
	await expect(sheet).toBeVisible();

	await sheet.getByRole('button', { name: 'Next feature' }).tap();
	await expect(page.getByRole('dialog', { name: 'Votes' })).toBeVisible();
	await expect(page.getByTestId('showcase-place')).toHaveText(`${at + 1} of ${all}`);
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

test('friends and messages are made-up people, kept from the server and the device', async ({
	page
}) => {
	const asked: string[] = [];
	const heard = (url: string) => {
		if (/\/api\/(friends|messages|account|profiles)/.test(new URL(url).pathname)) asked.push(url);
	};
	page.on('request', (r) => heard(r.url()));
	page.on('websocket', (socket) => heard(socket.url()));
	await page.goto('/features');
	const frame = frameOf(page);
	await pick(page, 'Friends', 'friends');
	await frame.getByRole('button', { name: 'Accept' }).tap({ timeout: DEMO_LOAD });
	await expect(frame.getByTestId('friend-list')).toContainText('Eve');

	await pick(page, 'Messages', 'messages');
	await frame.getByTestId('messages').getByText('Friday table').tap({ timeout: DEMO_LOAD });
	await frame.getByRole('textbox', { name: 'Message Friday table' }).fill('I will bring snacks');
	await frame.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(frame.getByTestId('chat-lines')).toContainText('I will bring snacks');

	expect(asked).toEqual([]);
	const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
	expect(kept).not.toContain('sample-');
	await page.goto('/friends');
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test.describe('on a computer', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test('the call has the table talking, with captions and no microphone', async ({ page }) => {
		await page.addInitScript(() => {
			navigator.mediaDevices.getUserMedia = () => {
				document.title = 'asked for a microphone';
				return Promise.reject(new DOMException('no', 'NotAllowedError'));
			};
		});
		await page.goto('/features');
		const frame = frameOf(page);
		await expect(frame.getByTestId('seat')).toHaveCount(8, { timeout: DEMO_LOAD });
		await pick(page, 'Captions', 'captions');
		await expect(frame.getByText('I nominated Fay')).toBeVisible({ timeout: DEMO_LOAD });
		await expect(frame.getByTestId('hand-mark')).toBeVisible();
		await frame.getByTestId('call-setup-open').tap();
		await expect(frame.getByRole('dialog')).toBeVisible();
		await page.keyboard.press('Escape');

		// Only where people talk: the board is clear of faces for every other feature.
		await pick(page, 'Votes', 'votes');
		await expect(frame.getByTestId('hand-mark')).toHaveCount(0);
		expect(await frame.locator('html').evaluate(() => document.title)).not.toContain('asked');
	});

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
	});
});

test('the demo games stay out of the games to resume and History', async ({ page }) => {
	await openGrimoire(page);
	// Each list says None once it has read this device's games (not just before it has).
	await page.goto('/join');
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
	await goTo(page, 'App', 'Features');
	await expect(page).toHaveURL(/\/features$/);
});
