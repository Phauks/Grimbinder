import { expect, test, type Page } from '@playwright/test';
import { chooseCollection, chooseGame, chooseScript } from './new-game.ts';

/**
 * Modes and special rules name the games they are written for, each at a version of its rules
 * (Trevor, 2026-12-17: "modes will need to be verified against a version number of the game,
 * in case there are updates"). New game offers only the chosen game's modes, and marks one
 * written for other rules; Inspect says which games and versions.
 */
const panel = (page: Page) => page.getByRole('main');

test('New game offers only the chosen game’s modes', async ({ page }) => {
	await page.goto('/new');
	const modes = panel(page).getByRole('combobox', { name: 'Game mode' });
	await modes.tap();
	await expect(
		page.getByRole('option', { name: 'Sushi Buffet (Beta)', exact: true })
	).toBeVisible();
	await page.keyboard.press('Escape');
	// Werewolf has no modes of its own yet, so only Standard, which changes nothing, is offered.
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await modes.tap();
	await expect(page.getByRole('option')).toHaveText(['Standard']);
});

test(
	'a mode written for newer rules is marked, and Inspect names its games',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await page.goto('/new');
		await panel(page).getByRole('button', { name: 'Add mode' }).tap();
		const dialog = page.getByRole('dialog', { name: 'Add a game mode' });
		await dialog.getByTestId('mode-file').fill(
			JSON.stringify({
				format: 2,
				id: 'later-buffet',
				name: 'Later Buffet',
				games: [{ id: 'botc', version: 7 }],
				sources: [],
				setup: { assignment: { kind: 'bag' } }
			})
		);
		await dialog.getByRole('button', { name: 'Confirm' }).tap();
		await expect(dialog).toHaveCount(0);
		const modes = panel(page).getByRole('combobox', { name: 'Game mode' });
		await expect(modes).toContainText('Later Buffet (Beta, for newer rules)');
		await panel(page).getByRole('button', { name: 'Inspect Later Buffet' }).tap();
		const inspect = page.getByRole('dialog', { name: 'Later Buffet' });
		await expect(inspect.getByTestId('inspect-games')).toHaveText(
			'Blood on the Clocktower, version 7 (this app plays version 6)'
		);
	}
);

// A mode that changes parts of its game plays them over the game's own (Trevor, 2026-12-17:
// games and modes "are the same"), and Inspect lists each changed part with the rest.
test('a mode that changes a part of its game shows the part in Inspect', async ({ page }) => {
	await page.goto('/new');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await panel(page).getByRole('button', { name: 'Add mode' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Add a game mode' });
	await dialog.getByTestId('mode-file').fill(
		JSON.stringify({
			format: 2,
			id: 'werewolf-on-the-block',
			name: 'Werewolf on the block',
			games: [{ id: 'werewolf', version: 3 }],
			sources: [],
			setup: {},
			game: { day: { kind: 'block', votes: 'sequence' } }
		})
	);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toHaveCount(0);
	await panel(page).getByRole('button', { name: 'Inspect Werewolf on the block' }).tap();
	const inspect = page.getByRole('dialog', { name: 'Werewolf on the block' });
	const day = inspect.locator('[data-part="game.day"]');
	await expect(day).toContainText('Day vote');
	await expect(day).toContainText('block');
});
