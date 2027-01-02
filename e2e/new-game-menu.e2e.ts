import { expect, test } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { chooseGameCategory, pickScript, showGames, toBoard } from './new-game.ts';
import { closePane, openPane, storytellerPane } from './players.ts';
import { dealToEveryone } from './deal.ts';
import { buildBag, openStep, setPlayers } from './bag-steps.ts';

// Trevor's playtest (2026-10-26): Game info's New game moves into the board's menu, now the
// pane's Session (2026-11-18), where it replaces End game once the game has ended. The sidebar
// keeps its own New game.

test("New game takes End game's place in the pane's Session once the game ends", async ({
	page
}) => {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	// While the game is in play the menu ends it, and has no New game.
	const menu = await openPane(page, 'Session');
	await expect(menu.getByRole('button', { name: 'New game' })).toHaveCount(0);
	await menu.getByRole('button', { name: 'End game' }).tap();
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Good won');

	// Ended: New game is first in Session, what the game needs next (Trevor, 2026-12-23), and
	// opens straight away.
	await openPane(page, 'Session');
	await expect(menu.getByRole('button', { name: 'End game' })).toHaveCount(0);
	await expect(menu.getByTestId('pane-session').getByRole('button').first()).toHaveText('New game');
	await menu.getByRole('button', { name: 'New game' }).tap();
	await expect(page.getByRole('alertdialog', { name: 'Start a new game?' })).toHaveCount(0);
	await expect(
		page.getByRole('dialog', { name: 'New game' }).getByRole('button', { name: 'Create game' })
	).toBeVisible();
});

// Trevor (2026-10-27): once the bag is dealt, Character selection did nothing from the menu (the
// selection screen sends a set-up game straight back), so it is no longer offered; unavailable
// items stay hidden rather than greyed.
test("the pane's Session offers Character selection only until the bag is dealt", async ({
	page
}) => {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await setPlayers(page, 5);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	const menu = storytellerPane(page);
	// Under Session with End game (Trevor, 2026-10-30: "related to pre and post game").
	const selection = menu
		.getByTestId('pane-session')
		.getByRole('button', { name: 'Character selection' });

	await page.goto(board);
	await openPane(page, 'Session');
	await expect(selection).toBeVisible();
	await closePane(page);

	await page.goto(`${board}/setup`);
	await openStep(page, 'Characters');
	for (const name of ['Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw'])
		await page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]')).tap();
	await buildBag(page);
	await expect(page).toHaveURL(`${board}/draw`);
	await dealToEveryone(page);

	// A full reload skips the flush that in-app navigation does, so the deal may still be
	// saving on a slow runner: reload until it has landed.
	await expect(async () => {
		await page.goto(board);
		await openPane(page, 'Session');
		await expect(menu.getByRole('button', { name: 'End game' })).toBeVisible();
		await expect(selection).toHaveCount(0, { timeout: 1000 });
	}).toPass();
});

// Trevor (2026-11-16): Character selection "should not be available from the end of the
// game, that doesn't make sense". Ended before the bag is dealt, neither the pane nor the bank's
// Set up leads back to it.
test('an ended game offers no way back to Character selection', async ({ page }) => {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await setPlayers(page, 5);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await page.goto(board);
	const menu = storytellerPane(page);
	await expect(page.getByRole('button', { name: 'Set up', exact: true })).toBeEnabled();
	await openPane(page, 'Session');
	await expect(menu.getByRole('button', { name: 'Character selection' })).toBeVisible();
	await menu.getByRole('button', { name: 'End game' }).tap();
	await page
		.getByRole('alertdialog', { name: 'End game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(page.getByTestId('game-over')).toBeVisible();

	await openPane(page, 'Session');
	await expect(menu.getByRole('button', { name: 'New game' })).toBeVisible();
	await expect(menu.getByRole('button', { name: 'Character selection' })).toHaveCount(0);
	await closePane(page);
	// The bank, with its Set up, gives way to History's strip.
	await expect(page.getByRole('button', { name: 'Set up', exact: true })).toHaveCount(0);
});

// Trevor (2026-12-24): "In game section, add search bar for new game".
test('New game finds a game by its name, from any category', async ({ page }) => {
	await addGameFiles(page, 'imposter', 'dry-county', 'crooked-council');
	await page.goto('/new-game');
	const games = page.getByTestId('new-game-games');
	const lines = games.getByRole('radio');
	await chooseGameCategory(page, 'Word games');
	const list = await games.boundingBox();

	const search = page.getByTestId('new-game-search');
	await search.fill('dry');
	await expect(lines).toHaveCount(1);
	await expect(page.getByTestId('new-game-category')).toHaveText('All games');
	// Fewer games leave everything under the list where it was.
	expect((await games.boundingBox())!.height).toBe(list!.height);
	await games.getByText('Dry County').tap();
	await expect(page.getByTestId('new-game-game')).toHaveText('Dry County');

	await showGames(page);
	await search.fill('no such game');
	await expect(games.getByText('No games')).toBeVisible();
	// Enter picks the first one found.
	await search.fill('crooked');
	await search.press('Enter');
	await expect(page.getByTestId('new-game-game')).toHaveText('Crooked Council');
	await showGames(page);
	await search.fill('');
	await expect(games.getByText('Last Orders')).toBeAttached();
});
