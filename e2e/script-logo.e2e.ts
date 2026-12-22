import { openTab } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard, chooseScript } from './new-game.ts';
import { openBoardTheme } from './theme.ts';

// Script logos (Trevor, 2026-10-18): TPI's edition logo for the base three, the author's
// `_meta.logo` link for other scripts, faint behind the board and beside the name in Search.

const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNoUFAAIgYIBQAWjgMBwmTFJwAAAABJRU5ErkJggg==',
	'base64'
);
const LOGO = 'https://logo.example/storm-front.png';

// Once the service worker runs, it fetches other sites' images itself, past page.route, so a
// stubbed logo would sometimes load from the real (missing) host and show the name instead
// (CI run 43778653412, as in homebrew-icon-fallback). These tests are about the page, not it.
test.use({ serviceWorkers: 'block' });

async function startGame(page: Page) {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

const loaded = (page: Page, selector: string) =>
	page.locator(selector).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);

test('the board shows the script logo faintly, with its switch and opacity', async ({ page }) => {
	await startGame(page);
	const logo = page.locator('.board [data-testid="script-logo"]');
	// TPI's own Trouble Brewing logo, bundled from botc-release.
	await expect(logo).toHaveAttribute('data-logo', '/data/logos/tb.webp');
	await expect.poll(() => loaded(page, '.board [data-testid="script-logo"] img')).toBe(true);
	await expect(logo).toHaveCSS('opacity', '0.3');
	// Centred on the board, inside the seat ring, and the picture stays in its box rather than
	// drawing at its own size (Trevor, 2026-10-18: "in the middle where people can appreciate it").
	const board = (await page.locator('.board').boundingBox())!;
	const box = (await logo.boundingBox())!;
	const img = (await logo.locator('img').boundingBox())!;
	expect(Math.abs(box.x + box.width / 2 - (board.x + board.width / 2))).toBeLessThan(2);
	expect(Math.abs(box.y + box.height / 2 - (board.y + board.height / 2))).toBeLessThan(2);
	expect(box.width).toBeLessThan(board.width / 2);
	expect(box.height).toBeLessThan(board.height / 2);
	expect(img).toEqual(box);
	// Taps go through it to the board.
	await expect(logo).toHaveCSS('pointer-events', 'none');

	// The board's looks, in the pane's Theme beside the board (Trevor, 2026-11-18).
	const dialog = await openBoardTheme(page, 'Board');
	const opacity = dialog.getByRole('slider', { name: 'Script logo opacity' });
	await opacity.fill('0.6');
	await expect(opacity).toHaveAttribute('aria-valuetext', '60%');
	await expect(logo).toHaveCSS('opacity', '0.6');
	await dialog.getByText('Script logo', { exact: true }).tap();
	await expect(logo).toHaveCount(0);

	// Saved on this device.
	await page.reload();
	await expect(page.getByTestId('seat').first()).toBeVisible();
	await expect(logo).toHaveCount(0);
});

test("Search shows a script's own logo beside its name, and in its details", async ({ page }) => {
	// Our Worker's slimmed rows (`readSearchPage`), the logo read from each script's _meta.
	const result = (scriptId: number, name: string, logo?: string) => ({
		scriptId,
		versionId: scriptId,
		name,
		version: '1.0.0',
		author: 'Trevor',
		type: 'Full',
		score: 1,
		characters: [{ id: 'chef' }, { id: 'imp' }],
		...(logo ? { logo } : {})
	});
	await page.route(/\/api\/botcscripts\/search\?/, (route) =>
		route.fulfill({
			json: {
				page: 1,
				count: 2,
				hasMore: false,
				results: [result(1, 'Storm Front', LOGO), result(2, 'No Logo Town')]
			}
		})
	);
	await page.route(LOGO, (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
	// BotC Scripts alone: the other sources aren't routed, and Search waits for every source.
	await page.addInitScript(() => {
		localStorage.setItem('grim-games:scripts:sources', JSON.stringify(['botc']));
		localStorage.setItem('grim-games:search:kind:v1', 'script');
	});
	await page.goto('/scripts');

	const row = (name: string) =>
		page.getByRole('button', { name: new RegExp(`^${name}`) }).getByTestId('script-logo');
	await expect(row('Storm Front')).toHaveAttribute('data-logo', LOGO);
	await expect(row('No Logo Town')).not.toHaveAttribute('data-logo');
	// The empty one keeps the logo's place, so the names line up.
	const width = async (name: string) => (await row(name).boundingBox())?.width;
	expect(await width('No Logo Town')).toBe(await width('Storm Front'));

	await page.getByRole('button', { name: /^Storm Front/ }).tap();
	// In the details, before the name as on /play (ScriptName), so it is decorative.
	await expect(page.getByTestId('script-details-name').locator('img')).toHaveAttribute('src', LOGO);
});

test("Join game shows each game's script logo beside its name", async ({ page }) => {
	// Trevor (2026-10-18): "resume game should include script logo".
	await startGame(page);
	await page.goto('/join');
	const row = page.getByRole('region', { name: 'Saved games' }).getByRole('listitem').first();
	const logo = row.getByTestId('script-logo');
	await expect(logo).toHaveAttribute('data-logo', '/data/logos/tb.webp');
	await expect.poll(() => loaded(page, '.games [data-testid="script-logo"] img')).toBe(true);
	const box = (await logo.boundingBox())!;
	const name = (await row.getByText('Trouble Brewing').boundingBox())!;
	expect(name.x).toBeGreaterThan(box.x + box.width);
});

test("without a logo, the board shows the script's name in its place", async ({ page }) => {
	// Trevor (2026-10-27): "If there is no script logo, I want to default writing the name of
	// the script in the background with appropriate font".
	const name = 'The Exceptionally Long Night Of The Whispering Lanterns';
	await page.goto('/library');
	await page.getByRole('button', { name: 'Import', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog
		.getByLabel('Link or JSON')
		.fill(JSON.stringify([{ id: '_meta', name }, 'chef', 'saint', 'imp']));
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('script-details-name')).toHaveText(name);
	await page.goto('/new');
	await pickScript(page, name);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	const shown = page.locator('.board [data-testid="board-name"]');
	await expect(page.locator('.board [data-testid="script-logo"]')).toHaveCount(0);
	await expect(shown).toHaveText(name);
	await expect(shown).toHaveCSS('opacity', '0.3');
	await expect(shown).toHaveCSS('pointer-events', 'none');
	// Centred where the logo goes, every word whole and inside its box.
	const board = (await page.locator('.board').boundingBox())!;
	const box = (await shown.boundingBox())!;
	expect(Math.abs(box.x + box.width / 2 - (board.x + board.width / 2))).toBeLessThan(2);
	expect(Math.abs(box.y + box.height / 2 - (board.y + board.height / 2))).toBeLessThan(2);
	const text = shown.locator('.text');
	await expect
		.poll(() =>
			text.evaluate(
				(el: HTMLElement) =>
					el.scrollWidth <= el.parentElement!.clientWidth &&
					el.offsetHeight <= el.parentElement!.clientHeight
			)
		)
		.toBe(true);
	// In the headings font, as a page's own title is.
	const headings = await page.evaluate(() => {
		const heading = document.body.appendChild(document.createElement('h2'));
		const font = getComputedStyle(heading).fontFamily;
		heading.remove();
		return font;
	});
	expect(await text.evaluate((el) => getComputedStyle(el).fontFamily)).toBe(headings);

	// The players' grim shows it the same way.
	// The grim cover too, in the logo's place, written once (Trevor, 2026-10-28: "in all
	// locations it would show up").
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover.getByTestId('cover-name')).toHaveText(name);
	await expect(cover.getByRole('heading', { name })).toHaveCount(1);
	await expect(cover.getByTestId('script-logo')).toHaveCount(0);
	await page.screenshot({ path: test.info().outputPath('cover-name.png') });
	await cover.getByRole('button', { name: 'Player view' }).tap();
	const view = page.getByTestId('cover-player-view');
	await openTab(view, 'Grim');
	await expect(view.getByTestId('board-name')).toHaveText(name);
});

test('a script that hides its title still shows its name on the grim cover when it has no logo', async ({
	page
}) => {
	// Trevor (2026-11-12): "When no script logo, grim cover doesn't show name of script".
	// `hideTitle` is for a logo that carries the title, so without one the name takes its place.
	const name = 'Lanterns Unlit';
	await page.route(LOGO, (route) => route.abort());
	await page.goto('/library');
	await page.getByRole('button', { name: 'Import', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog
		.getByLabel('Link or JSON')
		.fill(
			JSON.stringify([{ id: '_meta', name, hideTitle: true, logo: LOGO }, 'chef', 'saint', 'imp'])
		);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('script-details-name')).toHaveText(name);
	await page.goto('/new');
	await pickScript(page, name);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	// The logo's link fails, so the name stands in its place, written once.
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover.getByTestId('cover-name')).toHaveText(name);
	await expect(cover.getByTestId('cover-name')).toBeVisible();
	await expect(cover.getByRole('heading', { name })).toHaveCount(1);
});

test('a script that hides its title shows only its logo on the grim cover', async ({ page }) => {
	const name = 'Lanterns Lit';
	await page.route(LOGO, (route) =>
		route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
	);
	await page.goto('/library');
	await page.getByRole('button', { name: 'Import', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog
		.getByLabel('Link or JSON')
		.fill(
			JSON.stringify([{ id: '_meta', name, hideTitle: true, logo: LOGO }, 'chef', 'saint', 'imp'])
		);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('script-details-name')).toHaveText(name);
	await page.goto('/new');
	await pickScript(page, name);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover.getByTestId('script-logo')).toHaveAttribute('data-logo', LOGO);
	await expect(cover.getByTestId('cover-name')).toHaveCount(0);
	await expect(cover.getByRole('heading', { name })).toHaveCount(0);
});
