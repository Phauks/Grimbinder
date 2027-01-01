import { expect, test, type Page } from '@playwright/test';
import { toDayOne } from './execution.ts';
import { pickScript } from './new-game.ts';
import { closePane, settingsWindow } from './players.ts';

// Game settings (Trevor, 2026-10-28), the settings kept per game: each game keeps its own;
// Settings holds the default for new games. Since 2026-10-29 it is no longer a start-flow step:
// it opens over Character selection.

const marks = (page: Page) => page.getByTestId('seat').first().getByTestId('nomination-marks');

async function startToGameSettings(page: Page) {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await page.getByTestId('game-options').getByRole('button', { name: 'Game settings' }).tap();
	return page.getByRole('dialog', { name: 'Game settings' }).getByTestId('game-settings');
}

async function onToBoard(page: Page) {
	await page
		.getByRole('dialog', { name: 'Game settings' })
		.getByRole('button', { name: 'Close' })
		.tap();
	await page.getByTestId('setup-to-board').tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+$/);
}

test('Game settings opens on Character selection, and a choice there is kept for that game only', async ({
	page
}) => {
	const settings = await startToGameSettings(page);
	const track = settings.getByRole('checkbox', { name: 'Track nominations', includeHidden: true });
	await expect(track).not.toBeChecked();
	// Players' phones always show the day timer as a sun (Trevor, 2026-10-29): no choice of it.
	await expect(
		settings.getByRole('combobox', { name: 'Day timer on players’ phones' })
	).toHaveCount(0);
	await settings.getByText('Track nominations', { exact: true }).tap();
	await expect(track).toBeChecked();
	// What phones show beside Setup is chosen here too (Trevor, 2026-10-28).
	const look = settings.getByRole('combobox', { name: 'Picture before the game starts' });
	await look.tap();
	await page.getByRole('option', { name: 'Town', exact: true }).tap();
	await expect(look).toHaveText(/Town/);
	await onToBoard(page);
	// Session's Day and votes has the same settings, for this game (Trevor, 2027-01-01).
	const dialog = await settingsWindow(page, 'Day and votes');
	const inGame = dialog.getByRole('combobox', { name: 'Picture before the game starts' });
	await expect(inGame).toHaveText(/Town/);
	await closePane(page);
	// The marks are the day's (Trevor, 2026-12-23: no nominating before it).
	await expect(marks(page)).toHaveCount(0);
	await toDayOne(page);
	await expect(marks(page)).toBeVisible();

	await settingsWindow(page, 'Day and votes');
	await expect(
		dialog.getByRole('checkbox', { name: 'Track nominations', includeHidden: true })
	).toBeChecked();
	await dialog.getByText('Track nominations', { exact: true }).tap();
	// The game has started, so what shows before it has no row.
	await expect(inGame).toHaveCount(0);
	await closePane(page);
	await expect(marks(page)).toHaveCount(0);

	// The next game starts from Settings' default, untouched by the first game's choice.
	const next = await startToGameSettings(page);
	await expect(
		next.getByRole('checkbox', { name: 'Track nominations', includeHidden: true })
	).not.toBeChecked();
});

test('Game settings is no step: Character selection goes back to New game', async ({ page }) => {
	await startToGameSettings(page);
	await page
		.getByRole('dialog', { name: 'Game settings' })
		.getByRole('button', { name: 'Close' })
		.tap();
	const bar = page.getByRole('navigation', { name: 'Setup', exact: true });
	await expect(bar.getByRole('button', { name: 'Game settings' })).toHaveCount(0);
	await bar.getByRole('button', { name: 'New game' }).tap();
	await expect(page).toHaveURL(/\/new-game#back$/);
});

test('Game settings splits into Day and votes, Who can come in and Bag draw tabs that keep the dialog one size', async ({
	page
}) => {
	// Trevor (2026-10-29): "game settings page should be tabbed, so it doesn't run down one screen".
	const settings = await startToGameSettings(page);
	const tabs = settings.getByRole('tab');
	await expect(tabs).toHaveText(['Day and votes', 'Who can come in', 'Bag draw']);
	await expect(settings.getByText('Track nominations', { exact: true })).toBeVisible();
	await expect(settings.getByText('Slot machine reveal', { exact: true })).toBeHidden();
	const dialog = page.getByRole('dialog', { name: 'Game settings' });
	const before = (await dialog.boundingBox())!;

	await tabs.filter({ hasText: 'Bag draw' }).tap();
	await expect(settings.getByText('Slot machine reveal', { exact: true })).toBeVisible();
	await expect(settings.getByText('Track nominations', { exact: true })).toBeHidden();
	// A tab change never resizes the dialog (no reflow).
	const after = (await dialog.boundingBox())!;
	expect(Math.abs(after.height - before.height)).toBeLessThan(1);
	expect(Math.abs(after.y - before.y)).toBeLessThan(1);
	const slot = settings.getByRole('checkbox', { name: 'Slot machine reveal', includeHidden: true });
	await settings.getByText('Slot machine reveal', { exact: true }).tap();
	await expect(slot).toBeChecked();
});
