import { expect, test, type Page } from '@playwright/test';
import { firstNight } from './first-night.ts';
import { withMotion } from './motion.ts';
import { closePane } from './players.ts';
import { openMenu } from './shell.ts';

// The moons of the logo move as the app opens, as the menu opens and as night falls (Trevor,
// 2026-12-23: "I like the animations"). Which move plays when is src/lib/features/shell/moons/
// moves.ts, checked by its own unit tests; these check that each place plays it, and that nothing
// moves with animations off.

/** Holds back the app's code, so its loading screen stays. */
async function openSlowly(page: Page) {
	await page.route('**/_app/immutable/**/*.js', () => {});
	await page.goto('/', { waitUntil: 'commit' });
	await expect(page.getByRole('status', { name: 'Loading' }).locator('svg').first()).toBeVisible();
}

/** Where the left moon is and how much of it is dark, now. */
const bootMoon = (page: Page) =>
	page.evaluate(() =>
		['boot-moon-0', 'boot-dark-0'].map(
			(id) => getComputedStyle(document.getElementById(id)!).transform
		)
	);

test('the logo shows while the app loads, its moons rising', async ({ page }) => {
	await withMotion(page);
	await openSlowly(page);
	const first = await bootMoon(page);
	await expect.poll(() => bootMoon(page)).not.toEqual(first);
});

test('an old town passes behind the logo while the app loads', async ({ page }) => {
	await withMotion(page);
	await openSlowly(page);
	// One of the three, whose pictures are really there.
	const town = await page.locator('html').getAttribute('data-town');
	expect(['virginia-city', 'downieville', 'oregon']).toContain(town);
	for (const picture of [`${town}-1`, `${town}-2`])
		expect((await page.request.get(`/towns/${picture}.webp`)).headers()['content-type']).toBe(
			'image/webp'
		);
	const shops = page.locator('#boot-loading .shops').first();
	await expect(shops).toHaveCSS('background-image', new RegExp(`/towns/${town}-1\\.webp`));
	const at = () => shops.evaluate((row) => row.getBoundingClientRect().x);
	const first = await at();
	await expect.poll(at).toBeLessThan(first);
});

/** Counts, from before the page loads, how often a logo of the app starts to move. */
async function countMoves(page: Page): Promise<() => Promise<number>> {
	await page.addInitScript(() => {
		const count = window as unknown as { moves: number };
		count.moves = 0;
		new MutationObserver((changes) => {
			for (const { target } of changes)
				if ((target as Element).hasAttribute('data-moving')) count.moves += 1;
		}).observe(document, { subtree: true, attributeFilter: ['data-moving'] });
	});
	return () => page.evaluate(() => (window as unknown as { moves: number }).moves);
}

test("the app's own logo finishes the opening, once", async ({ page }) => {
	await withMotion(page);
	const moves = await countMoves(page);
	await page.goto('/');
	const title = page.getByRole('heading', { level: 1 }).locator('svg');
	await expect(title).toBeVisible();
	await expect.poll(moves).toBeGreaterThan(0);
	await expect(title).not.toHaveAttribute('data-moving');
	// Coming back to Home within the app is not the app opening.
	await page.getByRole('main').getByRole('link', { name: 'Create room' }).tap();
	await expect(title).toBeHidden();
	const before = await moves();
	await page.goBack();
	await expect(title).toBeVisible();
	expect(await moves()).toBe(before);
});

test('with animations off the logo and the town stand still while the app loads', async ({
	page
}) => {
	const moving = () =>
		page.evaluate(
			() =>
				// All but the whole screen's own fade in.
				[...document.querySelectorAll('#boot-loading *')].flatMap((part) => part.getAnimations())
					.length
		);
	await openSlowly(page);
	expect(await moving()).toBe(0);
	// Off in the app's own settings counts too, whatever the device says.
	await withMotion(page);
	await page.evaluate(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ animations: 'off' }))
	);
	await openSlowly(page);
	expect(await moving()).toBe(0);
});

test("the menu's moons swing as it opens, then hang still", async ({ page }) => {
	await page.goto('/');
	const menuLogo = (await openMenu(page)).locator('svg[data-moons]');
	// Animations are off in tests unless one turns them on: nothing swings.
	await expect(menuLogo).toBeVisible();
	await expect(menuLogo).not.toHaveAttribute('data-moving');
	await page.keyboard.press('Escape');
	await expect(menuLogo).toBeHidden();

	await withMotion(page);
	await openMenu(page);
	await expect(menuLogo).toHaveAttribute('data-moving');
	await expect(menuLogo).not.toHaveAttribute('data-moving');
});

test('pressing the moons takes them through their phases', async ({ page }) => {
	await page.goto('/');
	const title = page.getByRole('heading', { level: 1 }).locator('svg');
	const moons = title.getByTestId('press-moons');
	const box = (await moons.boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
	// Animations are off in tests unless one turns them on: a press does nothing.
	await moons.tap();
	await expect(title).not.toHaveAttribute('data-moving');

	await withMotion(page);
	await moons.tap();
	await expect(title).toHaveAttribute('data-moving');
	await expect(title).not.toHaveAttribute('data-moving');

	// In the menu too, over the swing it opens with.
	const menuLogo = (await openMenu(page)).locator('svg[data-moons]');
	await expect(menuLogo).toHaveAttribute('data-moving');
	await expect(menuLogo).not.toHaveAttribute('data-moving');
	await menuLogo.getByTestId('press-moons').tap();
	await expect(menuLogo).toHaveAttribute('data-moving');
	await expect(menuLogo).not.toHaveAttribute('data-moving');
});

test.describe('on a laptop', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test('the moons of the logo beside the Room go through their phases too', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one laptop run is enough');
		await page.goto('/room');
		const logo = page.getByRole('navigation').locator('.brand svg');
		await expect(logo).toBeVisible();
		await withMotion(page);
		await logo.getByTestId('press-moons').tap();
		// It is a link Home as well, and the sidebar stays as the page changes.
		await expect(logo).toHaveAttribute('data-moving');
		await expect(page).toHaveURL('/');
		await expect(logo).not.toHaveAttribute('data-moving');
	});
});

test('the moons in a game are full at night and turn back by day', async ({ page }) => {
	await firstNight(page);
	await closePane(page);
	const moons = page.getByTestId('game-logo').locator('svg').filter({ visible: true });
	await expect(moons).toHaveAttribute('data-moons', 'full');
	// Pressed, they go through their phases here too (Trevor, 2027-01-02), and back to full.
	await withMotion(page);
	await moons.getByTestId('press-moons').tap();
	await expect(moons).toHaveAttribute('data-moving');
	await expect(moons).not.toHaveAttribute('data-moving');
	await expect(moons).toHaveAttribute('data-moons', 'full');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	// The cover says it is night with the same moons.
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover.getByTestId('cover-app-logo').locator('svg')).toHaveAttribute(
		'data-moons',
		'full'
	);
	await cover.getByRole('button', { name: 'Close' }).tap();

	await withMotion(page);
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'End night', exact: true })
		.tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(moons).toHaveAttribute('data-moving');
	await expect(moons).toHaveAttribute('data-moons', 'crescent');
	await expect(moons).not.toHaveAttribute('data-moving');
});
