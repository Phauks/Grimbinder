import { expect, test } from '@playwright/test';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { addGameFiles } from './game-files.ts';
import { addPlayers, chooseScript, createGame } from './new-game.ts';
import { openMenu } from './shell.ts';

// Home (plan M69, Trevor 2026-11-06: option A, with the room code typed on Home itself).
test('Home starts a game, takes a room code and links the Workshop and Create pages', async ({
	page
}) => {
	await page.goto('/');
	const main = page.getByRole('main');

	// New game is a link, and no Daily puzzle button (Trevor, 2026-11-06).
	await expect(main.getByRole('link', { name: 'New game' })).toHaveAttribute('href', /\/room$/);
	await expect(main.getByRole('button', { name: 'Daily puzzle' })).toHaveCount(0);

	// Join game's own code form: a code is looked up before anyone joins, as on Join game.
	const join = main.getByRole('button', { name: 'Join as player' });
	await expect(join).toBeDisabled();
	await main.getByRole('textbox', { name: 'Room Code' }).fill('000 001');
	await expect(main.getByTestId('room-preview')).toHaveText('There’s no open game with this code.');
	await expect(join).toBeDisabled();

	// Every place in the menu's Workshop and Create groups, each a big enough tap target.
	const places = main.getByTestId('home-places').getByRole('link');
	await expect(places).toHaveText([
		'Search',
		'Categories',
		'Charts',
		'Updates',
		'My items',
		'File guide',
		'Library',
		'Script builder',
		'Character builder',
		'Game designer',
		'Info tokens',
		'Rooms',
		'Character Analyzer'
	]);
	for (const box of await Promise.all((await places.all()).map((l) => l.boundingBox()))) {
		expect(box!.height).toBeGreaterThanOrEqual(44);
	}
	await places.filter({ hasText: 'Library' }).tap();
	await expect(page).toHaveURL(/\/library$/);
});

// The app's logo is Home's title on a phone; beside the sidebar, whose top is the logo, the title
// is plain "Home", so the name never shows twice side by side (Trevor, 2026-12-23).
test('the logo heads Home, the menu and the sidebar once each', async ({ page }) => {
	await page.goto('/');
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toHaveText(APP_NAME);
	const row = (await title.boundingBox())!;
	const logo = (await title.locator('svg').boundingBox())!;
	expect(logo.height).toBeLessThanOrEqual(row.height);
	expect(logo.x + logo.width).toBeLessThanOrEqual(row.x + row.width);
	const drawer = await openMenu(page);
	await expect(drawer.getByRole('heading', { name: APP_NAME }).locator('svg')).toBeVisible();

	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto('/');
	await expect(title).toHaveText('Home');
	await expect(page.getByRole('link', { name: APP_NAME }).locator('svg')).toBeVisible();
});

test('Home leads with the last game, one tap back into it', async ({ page }) => {
	await page.goto('/');
	// No game yet: no row.
	await expect(page.getByRole('main').getByTestId('last-game')).toHaveCount(0);
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const game = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await page.goto('/');
	const last = page.getByRole('main').getByTestId('last-game');
	await expect(last).toHaveAccessibleName('Last game: Trouble Brewing');
	await last.tap();
	await expect(page).toHaveURL(new RegExp(game));
});

// A game played without a board comes back the same way (Trevor, 2026-12-18, from the
// Clocktower-only audit): the word games, one night games and the election games were missing.
test('a word game still going is the last game, and in Join game', async ({ page }) => {
	await addGameFiles(page, 'imposter');
	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await addPlayers(page, ['Alex', 'Bea', 'Cal']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('wildheart-imposter')).toBeVisible();

	await page.goto('/');
	const last = page.getByRole('main').getByTestId('last-game');
	await expect(last).toHaveAccessibleName('Last game: Imposter');
	await expect(last).toContainText('3 players');
	await last.tap();
	await expect(page).toHaveURL(/\/word-games\/wildheart-imposter$/);
	await expect(page.getByTestId('wildheart-imposter')).toBeVisible();

	// Join game lists it with the towns kept with no Storyteller.
	await page.goto('/join');
	const row = page.getByTestId('players-only-games').getByRole('link');
	await expect(row).toContainText('Imposter');
	await expect(row).toContainText('3 players');

	// Deleting it from Last game's ⋯ ends it on this device.
	await page.goto('/');
	await page.getByRole('main').getByRole('button', { name: 'Last game options' }).tap();
	await page.getByRole('menuitem', { name: 'Delete game' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete this game?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByRole('main').getByTestId('last-game')).toHaveCount(0);
	await page.goto('/word-games/wildheart-imposter');
	await expect(page.getByTestId('word-game-add-player')).toBeVisible();
});

test('Home shows your Profile and History counts, and opens the Profile', async ({ page }) => {
	await page.goto('/');
	const card = page.getByRole('main').getByTestId('home-profile');
	await expect(card.getByTestId('profile-avatar')).toBeVisible();
	await expect(card.getByRole('definition')).toHaveText(['0', '0', '0']);
	await card.tap();
	// The Profile's own page (Trevor, 2026-12-18: Profile and Account on one page).
	await expect(page).toHaveURL(/\/profile$/);
	await expect(page.getByTestId('profile')).toBeVisible();
});
