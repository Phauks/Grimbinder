import { expect, test } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { createGame } from './new-game.ts';

/**
 * Data packs (Trevor, 2026-12-26): word lists and questions made in the Library, which the word
 * games then offer beside their own.
 */
test('a data pack made in the Library is offered to a word game', async ({ page }) => {
	await addGameFiles(page, 'imposter');
	await page.goto('/library');
	await page.getByRole('button', { name: 'Add', exact: true }).tap();
	await page.getByRole('menuitem', { name: 'New data pack' }).tap();
	const editor = page.getByRole('dialog', { name: 'New data pack' });
	await editor.getByLabel('Pack name').fill('Harbour words');
	await editor.getByLabel('Name', { exact: true }).fill('Boats');
	await editor.getByLabel('Words, one per line').fill('Canoe\nFerry\nYacht');
	await editor.getByRole('button', { name: 'Confirm' }).tap();
	const pane = page.getByRole('dialog', { name: 'Harbour words' });
	await expect(pane.getByTestId('data-pack-contents')).toContainText('Boats');

	await createGame(page, 'Imposter', /\/word-games\//);
	await page.getByTestId('word-game-list').tap();
	await page.getByRole('option', { name: 'Boats' }).tap();
	await expect(page.getByTestId('word-game-list')).toContainText('Boats');
});
