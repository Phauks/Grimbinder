import { expect, test } from '@playwright/test';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { goTo, menuButton, noNews, openMenu } from './shell.ts';

// Trevor (2026-10-16): Create room, Join game, Scripts and the other destinations in a left
// sidebar reachable from every part of the app; a drawer on phones.

test('on a phone, the header menu opens a drawer with every destination', async ({ page }) => {
	test.skip(test.info().project.name !== 'phone', 'phone layout');
	await noNews(page);
	await page.goto('/');
	const menu = menuButton(page);
	await expect(menu).toHaveAttribute('aria-expanded', 'false');
	await menu.tap();
	const drawer = page.getByRole('dialog', { name: APP_NAME });
	await expect(drawer).toBeVisible();
	// The hamburger in the same spot closes it again.
	await drawer.getByRole('button', { name: 'Close menu' }).first().tap();
	await expect(drawer).toBeHidden();
	await menu.tap();
	// Sections on a rail, as in the game's pane, each with its places beside it (Trevor,
	// 2026-12-23, "A: Rail and list"). Headed with the app's name, not "Menu" (Trevor, 2026-10-18).
	await expect(drawer.getByRole('heading')).toHaveText([APP_NAME]);
	await expect(drawer.getByRole('tab')).toHaveText([
		'Play',
		'Workshop',
		'Create',
		'Social',
		'You',
		'Help',
		'App',
		'Legal'
	]);
	// Home is in Play, so the menu opens there.
	await expect(drawer.getByRole('tab', { name: 'Play' })).toHaveAttribute('aria-selected', 'true');
	const places = {
		Play: ['Home', 'Room', 'Join Game'],
		Workshop: ['Discover', 'Search', 'Charts', 'Updates', 'My Items', 'File Guide', 'Library'],
		// The builders have their own section (Trevor, 2026-10-31), headed Create (2026-11-01).
		Create: [
			'Script Builder',
			'Character Builder',
			'Game Designer',
			'Background Builder',
			'Laurel Builder',
			'Info Tokens',
			'Spaces',
			'Character Analyzer'
		],
		// Everything about other people (Trevor, 2026-12-25).
		Social: ['Messages', 'Friends', 'Groups', 'Events', 'Rulings', 'Forum'],
		// History sits under You with Profile (Trevor, 2026-10-29). Achievements joins them, and News
		// and Roadmap join App, once they have something (Trevor, 2026-12-31).
		You: ['Profile', 'History', 'Use a Code'],
		// Apart from App, which was getting long (Trevor, 2026-12-26).
		Help: ['Features', 'FAQ', 'Status', 'Diagnostics'],
		App: [
			'About',
			'Contribute',
			'Downloads',
			'Extensions',
			'Developer API',
			'Changelog',
			'Credits'
		],
		Legal: ['Privacy', 'Terms', 'Age Requirements', 'Security and Rules']
	};
	for (const [section, names] of Object.entries(places)) {
		await drawer.getByRole('tab', { name: section }).tap();
		await expect(
			drawer.getByRole('list', { name: section, exact: true }).getByRole('link')
		).toHaveText(names);
		// Only the chosen section's places show, and under App the build line's commit link.
		await expect(drawer.getByRole('link').filter({ visible: true })).toHaveCount(
			names.length + (section === 'App' ? 1 : 0)
		);
	}
	await drawer.getByRole('tab', { name: 'Workshop' }).tap();
	await drawer.getByRole('link', { name: 'Search' }).tap();
	await expect(page).toHaveURL(/\/workshop\/search$/);
	await expect(drawer).toBeHidden();

	await menu.tap();
	await expect(drawer.getByRole('link', { name: 'Search' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await drawer.getByRole('button', { name: 'Settings' }).tap();
	await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
});

test.describe('on a computer', () => {
	test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

	test('the sidebar stays beside every page, and the hamburger closes and opens it', async ({
		page
	}) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.goto('/privacy');
		const nav = page.getByRole('navigation', { name: 'Menu' });
		const menu = menuButton(page);
		await expect(nav).toBeVisible();
		await expect(menu).toHaveAttribute('aria-expanded', 'true');

		await goTo(page, 'Create', 'Character Analyzer');
		await expect(page).toHaveURL(/\/character-analyzer$/);
		await expect(nav.getByRole('link', { name: 'Character Analyzer' })).toHaveAttribute(
			'aria-current',
			'page'
		);

		await menu.click();
		await expect(nav).toBeHidden();
		await expect(menu).toHaveAttribute('aria-expanded', 'false');
		// Remembered on the device; no drawer opens on a wide screen.
		await page.reload();
		await expect(nav).toBeHidden();
		await menu.click();
		await expect(nav).toBeVisible();
		await expect(page.getByRole('dialog', { name: APP_NAME })).toHaveCount(0);
	});

	// A section picked to look around in lasts until the next page, which opens its own.
	test('the sidebar opens on the section its page is in', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.goto('/library');
		const nav = page.getByRole('navigation', { name: 'Menu' });
		const tile = (name: string) => nav.getByRole('tab', { name });
		await expect(tile('Workshop')).toHaveAttribute('aria-selected', 'true');
		await expect(nav.getByRole('link', { name: 'Library' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await tile('Create').click();
		await expect(page).toHaveURL(/\/library$/);
		await nav.getByRole('link', { name: 'Info tokens' }).click();
		await expect(page).toHaveURL(/\/info-tokens$/);
		await expect(tile('Create')).toHaveAttribute('aria-selected', 'true');
		// A link on the page itself moves the menu too.
		await tile('App').click();
		await page.goBack();
		await expect(tile('Workshop')).toHaveAttribute('aria-selected', 'true');
	});

	// Trevor (2026-10-29): "modals get buttons, locations get the current". Every menu row goes
	// to a place; Profile, Settings, Full screen (where the browser can, since the board's menu went into its
	// pane, 2026-11-18), Install app (where the browser can install, as this Android
	// one can, 2026-11-16), Submit feedback and Check for updates (2026-12-23) are buttons under the
	// sections.
	test('menu rows only go to places; actions are buttons under them', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.goto('/');
		const nav = page.getByRole('navigation', { name: 'Menu' });
		await expect(nav.getByRole('listitem').first()).toBeVisible();
		for (const item of await nav.getByRole('listitem').all()) {
			await expect(item.getByRole('button')).toHaveCount(0);
			await expect(item.getByRole('link')).toHaveCount(1);
		}
		await expect(nav.getByTestId(/^nav-action-/)).toHaveText([
			'Settings',
			'Full Screen',
			'Feedback',
			'Updates'
		]);
		// One row, level with each other, each its full name to a screen reader.
		const boxes = await Promise.all(
			(await nav.getByTestId(/^nav-action-/).all()).map((action) => action.boundingBox())
		);
		expect(new Set(boxes.map((box) => `${box!.y} ${box!.height}`)).size).toBe(1);
		await expect(nav.getByRole('button', { name: 'Check for updates' })).toBeVisible();
		// Install app is at the end of App.
		await nav.getByRole('tab', { name: 'App' }).click();
		await expect(nav.getByTestId('nav-action-install')).toHaveText('Install App');
		await nav.getByRole('button', { name: 'Submit feedback' }).click();
		await expect(page.getByRole('dialog', { name: 'Feedback' })).toBeVisible();
	});
});

// The Character Analyzer's parts are a bar along the foot of a narrow laptop's screen.
test.describe('on a narrow computer', () => {
	test.use({ viewport: { width: 1024, height: 600 } });

	test("a bar pinned to the foot leaves the menu's buttons in view", async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'computer layout');
		await page.goto('/character-analyzer');
		const bar = (await page.locator('.pinned-bottom').boundingBox())!;
		const settings = page
			.getByRole('navigation', { name: 'Menu' })
			.getByTestId('nav-action-settings');
		const box = (await settings.boundingBox())!;
		expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
		await settings.tap();
		await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
	});
});

// On a window too short for the menu, the rail and the places each scroll by themselves, and
// what is under them stays in reach.
test.describe('on a short screen', () => {
	test.use({ viewport: { width: 390, height: 420 } });

	test('every section, place and Settings can be reached', async ({ page }) => {
		test.skip(test.info().project.name !== 'phone', 'phone layout');
		await page.goto('/privacy');
		const drawer = await openMenu(page);
		await expect(drawer.getByRole('button', { name: 'Settings', exact: true })).toBeInViewport({
			ratio: 1
		});
		await drawer.getByRole('tab', { name: 'Legal' }).tap();
		const last = drawer.getByRole('link', { name: 'Security and rules' });
		await last.scrollIntoViewIfNeeded();
		await expect(last).toBeInViewport({ ratio: 1 });
		await drawer.getByRole('tab', { name: 'Play' }).tap();
		await expect(drawer.getByRole('link', { name: 'Home' })).toBeInViewport({ ratio: 1 });
	});
});
