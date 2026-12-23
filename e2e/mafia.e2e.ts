import { expect, test } from '@playwright/test';
import { chooseCollection, chooseGame, chooseScript } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { pickNumber } from './number-select.ts';
import { openStep } from './bag-steps.ts';

/**
 * Mafia as a game (Trevor, 2026-12-17: "Let's start with easy games like the secret word games
 * and mafia"): its script names the game, so choosing it on New game sets up Mafia's counts.
 * The rules are Dmitry Davidoff's, as https://en.wikipedia.org/wiki/Mafia_(party_game) gives them.
 */
test('Classic Mafia starts from New game with a third of the players Mafiosi', async ({ page }) => {
	await addGameFiles(page, 'mafia');
	await page.goto('/new');
	await chooseGame(page, 'Mafia (Custom)');
	await chooseCollection(page, 'Mafia');
	await chooseScript(page, 'Classic Mafia');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await pickNumber(page, 'Players', 9);
	await expect(page.getByTestId('player-count')).toHaveText('9');
	// Mafia deals only Villagers and Mafiosi, so the table has those two rows.
	const table = page.getByTestId('setup-table');
	await expect(table.locator('tbody tr')).toHaveCount(2);
	await expect(table.locator('tbody [data-current]')).toHaveText(['6', '3']);
	await openStep(page, 'Characters');
	for (const name of ['Villager', 'Detective', 'Doctor', 'Mafioso'])
		await expect(
			page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]'))
		).toBeVisible();
});
