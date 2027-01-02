import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { itemAction, libraryItem, libraryTable } from './library-actions.ts';
import { pickOption } from './new-game.ts';
import { expectWayBack } from './shell.ts';

// A table made in the Game designer (Trevor, 2027-01-01: "Yes, table file, then a Table maker",
// then "A: in the designer's three columns"), with no Tabletop Simulator file behind it.

async function openMaker(page: Page) {
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^None, a new game/ }).tap();
	await page.getByTestId('designer-played').getByText('On a table', { exact: true }).tap();
	await expect(page.getByTestId('table-maker')).toBeVisible();
}

/** A picture as a file, `name` being what its card is called. */
async function pictureFile(page: Page, name: string, width: number, height: number) {
	const url = await page.evaluate(
		([name, width, height]) => {
			const canvas = Object.assign(document.createElement('canvas'), { width, height });
			const draw = canvas.getContext('2d')!;
			draw.fillStyle = 'teal';
			draw.fillRect(0, 0, canvas.width, canvas.height);
			draw.fillStyle = 'white';
			draw.fillText(String(name), 20, 40);
			return canvas.toDataURL('image/png');
		},
		[name, width, height] as const
	);
	return {
		name: `${name}.png`,
		mimeType: 'image/png',
		buffer: Buffer.from(url.split(',')[1]!, 'base64')
	};
}

async function addPiece(page: Page, kind: string) {
	await page.getByTestId('table-maker-add').tap();
	await page.getByRole('menuitem', { name: kind, exact: true }).tap();
}

test('a table made in the Game designer is kept in the Library and played', async ({ page }) => {
	test.slow();
	await openMaker(page);
	await page.getByTestId('table-maker-name').fill('Main Street');
	await addPiece(page, 'Cards');
	const piece = page.getByTestId('table-maker-piece');
	await piece.getByTestId('table-maker-piece-name').fill('Shops');
	await expect(piece.getByRole('heading', { name: 'Shops' })).toBeVisible();

	// Its cards are on a page of their own, which leads back to the table.
	await piece.getByTestId('table-maker-edit-held').tap();
	await page.waitForURL('**/game-designer/cards**');
	await expectWayBack(page);
	const list = page.getByTestId('table-maker-list');
	const card = page.getByTestId('table-maker-held');
	const openLast = async () => {
		if (!(await card.isVisible())) await list.getByRole('button').last().tap();
	};
	await openLast();
	await card.getByTestId('table-maker-held-words').fill('Bakery');
	await card.getByTestId('table-maker-held-words-about').fill('Take one coin.');
	await expect(page.getByText('Bakery').first()).toBeVisible();
	await page.goBack();
	if (!page.url().includes('/cards')) await piece.getByTestId('table-maker-edit-held').tap();
	await page.getByTestId('table-maker-add-held').tap();
	await openLast();
	await card.getByTestId('table-maker-held-words').fill('Florist');
	await page.getByRole('link', { name: 'Game Designer' }).first().tap();
	await expect(piece.getByRole('link', { name: 'Florist' })).toBeVisible();
	await pickOption(page, piece.getByTestId('table-maker-deal'), '2');

	await page.getByTestId('builder-save').tap();
	await expect(page.getByTestId('builder-save')).toBeDisabled();
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.goto('/library');
	await libraryTable(page)
		.getByRole('button', { name: /^Main Street/ })
		.tap();
	await libraryItem(page, 'Main Street').getByRole('button', { name: 'Open on table' }).tap();
	await page.waitForURL('**/open-table');
	// The first deal is as many as the maker said.
	await page.getByTestId('open-table-surface').getByRole('button', { name: 'Shops' }).tap();
	await page.getByTestId('piece-actions').getByRole('button', { name: 'Deal 2 each' }).tap();
	await page.getByTestId('open-table-hand').getByRole('button', { name: 'Bakery' }).tap();
	await expect(page.getByText('Take one coin.').first()).toBeVisible();

	await page.goto('/library');
	await libraryTable(page)
		.getByRole('button', { name: /^Main Street/ })
		.tap();
	await libraryItem(page, 'Main Street').getByRole('button', { name: 'Edit', exact: true }).tap();
	await expect(page.getByTestId('table-maker-name')).toHaveValue('Main Street');
});

test('cards are made from pictures on the device, one each or cut from a sheet', async ({
	page
}) => {
	test.slow();
	await openMaker(page);
	await page.getByTestId('table-maker-name').fill('Picture shops');
	await addPiece(page, 'Cards');
	await page.getByTestId('table-maker-edit-held').tap();
	const list = page.getByTestId('table-maker-list').getByRole('button');
	await page
		.getByTestId('table-maker-pictures-file')
		.setInputFiles([
			await pictureFile(page, 'assay-office', 500, 700),
			await pictureFile(page, 'old-corner', 500, 700)
		]);
	// The new deck's blank card is gone.
	await expect(list).toHaveCount(2);
	await expect(list.first()).toContainText('Assay office');
	await expect(list.first().locator('[data-picture]')).toHaveCSS('background-image', /blob:/);

	await page.getByTestId('table-maker-cut-sheet').tap();
	await expectWayBack(page);
	await page
		.getByTestId('table-maker-sheet-file')
		.setInputFiles(await pictureFile(page, 'sheet', 1500, 1400));
	await pickOption(page, page.getByTestId('table-maker-across'), '3');
	await pickOption(page, page.getByTestId('table-maker-down'), '2');
	await pickOption(page, page.getByTestId('table-maker-sheet-count'), '5');
	await page.getByTestId('table-maker-cut').tap();
	await expect(list).toHaveCount(7);

	// A file taken elsewhere has them inside, and a room gets a copy of each.
	await page.getByTestId('builder-save').tap();
	await expect(page.getByTestId('builder-save')).toBeDisabled();
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.goto('/library');
	await libraryTable(page)
		.getByRole('button', { name: /^Picture shops/ })
		.tap();
	const loading = page.waitForEvent('download');
	await (await itemAction(libraryItem(page, 'Picture shops'), 'Download')).tap();
	const file = JSON.parse(await readFile(await (await loading).path(), 'utf8'));
	expect(Object.keys(file.pictures)).toHaveLength(3);
	await libraryItem(page, 'Picture shops').getByRole('button', { name: 'Open on table' }).tap();
	await page.waitForURL('**/open-table');
	await expect(page.getByText('The table is ready')).toBeVisible();
	await expect(page.getByText(/couldn.t be/i)).toHaveCount(0);
});
