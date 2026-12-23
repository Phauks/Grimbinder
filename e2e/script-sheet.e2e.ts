import { expect, test, type Page } from '@playwright/test';
import { openCustomSheet, toBoard } from './new-game.ts';

/**
 * The Choose a script sheet (Trevor, 2026-11-06, option B of "Custom script picker"): one
 * sheet for every custom script, with this device's scripts, Search's online sources and
 * Import, used by New game's Custom and /play's Custom alike.
 */

const bigTown = [
	{ id: '_meta', name: 'Big Town', author: 'Someone Big' },
	...['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller'],
	...['undertaker', 'monk', 'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor'],
	...['butler', 'drunk', 'recluse', 'saint', 'poisoner', 'spy', 'scarletwoman', 'baron', 'imp']
];

test.beforeEach(async ({ page }) => {
	await page.route('**/api/collections/*', (route) =>
		route.fulfill({
			json: {
				scripts: [
					{
						link: 'https://drive.google.com/file/d/big/view',
						page: 'https://docs.google.com/document/d/x/edit#heading=h.big',
						json: bigTown
					}
				]
			}
		})
	);
});

const sheet = (page: Page) => page.getByTestId('script-sheet');

/** Sets the sheet's Where drop-down. */
async function lookIn(page: Page, where: string) {
	await sheet(page).getByRole('combobox', { name: 'Where' }).tap();
	await page.getByRole('option', { name: where, exact: true }).tap();
}

test('New game finds an online script in the sheet without leaving the screen', async ({
	page
}) => {
	await page.goto('/new');
	const field = await openCustomSheet(page);
	// This device's scripts first: none saved yet.
	await expect(sheet(page).getByRole('combobox', { name: 'Where' })).toHaveText(/On this device/);
	await expect(sheet(page)).toContainText('No scripts');
	await lookIn(page, 'Carousel Script Collection');
	await sheet(page).getByRole('button').filter({ hasText: 'Big Town' }).tap();
	await expect(sheet(page)).toBeHidden();
	await expect(page).toHaveURL(/\/new$/);
	await expect(field).toHaveText('Big Town');
	// Custom lists it, under the import field in place of the Collection drop-down.
	await expect(page.getByTestId('script-import')).toBeVisible();
	await expect(page.getByTestId('chosen-script').getByTestId('script-byline')).toHaveText(
		'by Someone Big'
	);
	// Saved to Recent, so the sheet lists it on this device next time.
	await openCustomSheet(page);
	await expect(
		sheet(page)
			.getByRole('region', { name: 'Recent' })
			.getByRole('button', { name: /Big Town/ })
	).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toBeHidden();
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
});

test('Import opens from the sheet', async ({ page }) => {
	await page.goto('/new');
	await openCustomSheet(page);
	await page
		.getByRole('dialog', { name: 'Choose a script' })
		.getByRole('button', { name: 'Import', exact: true })
		.tap();
	const add = page.getByRole('dialog', { name: 'Import', exact: true });
	await expect(add).toBeVisible();
	await expect(add.getByRole('button', { name: 'Upload File' })).toBeVisible();
	await expect(add.getByRole('button', { name: 'Take a Photo' })).toBeVisible();
});

test("/play's Custom opens the same sheet, and a pick plays at once", async ({ page }) => {
	await page.goto('/play');
	await page.getByRole('button', { name: 'Custom' }).tap({ timeout: 15_000 });
	await lookIn(page, 'Carousel Script Collection');
	await sheet(page).getByRole('button').filter({ hasText: 'Big Town' }).tap();
	await expect(sheet(page)).toBeHidden();
	await expect(page.getByRole('heading', { name: 'Big Town', level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/play$/);
});
