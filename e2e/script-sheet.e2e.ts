import { expect, test, type Page } from '@playwright/test';
import { openCustomSheet, toBoard } from './new-game.ts';
import { answerSite, BOTC, botcAnswer, listsHave } from './script-sites.ts';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';

/**
 * The Choose a script sheet (Trevor, 2026-11-06, option B of "Custom script picker"): one
 * sheet for every custom script, with this device's scripts, the Workshop's, the Library's
 * connectors and Import, used by New game's Custom and /play's Custom alike. One list, or one
 * place of it, chosen down the side where there is room and from a drop-down on a phone
 * (Trevor, 2026-12-28).
 */

const bigTown = [
	{ id: '_meta', name: 'Big Town', author: 'Someone Big' },
	...['barkeep', 'bookkeeper', 'privateeye', 'cardcounter', 'pianoplayer', 'cardreader'],
	...['coroner', 'deputy', 'telegraphoperator', 'newlywed', 'gunfighter', 'sheriff', 'saloonowner'],
	...[
		'hiredhand',
		'impostor',
		'loner',
		'folkhero',
		'apothecary',
		'peepingtom',
		'righthand',
		'railroadtycoon',
		'outlaw'
	]
];

test.beforeEach(async ({ page }) => {
	await listsHave(page, bigTown);
});

const sheet = (page: Page) => page.getByTestId('script-sheet');

/** Narrows the sheet to one place: its button down the side, or the drop-down on a phone. */
async function lookIn(page: Page, where: string) {
	const side = sheet(page).getByRole('navigation', { name: 'Where' });
	await expect(sheet(page)).toBeVisible();
	if (await side.isVisible()) await side.getByRole('button', { name: where, exact: true }).tap();
	else {
		await sheet(page).getByRole('combobox', { name: 'Where' }).tap();
		await page.getByRole('option', { name: where, exact: true }).tap();
	}
}

const connectors = (page: Page) => sheet(page).getByRole('region', { name: 'Connectors' });

/** The Workshop holds these items and no others, each downloadable with its file. */
async function workshopHolds(
	page: Page,
	...items: { id: string; kind: 'connector' | 'converter'; name: string; file: unknown }[]
) {
	const listed = items.map(({ id, kind, name }) => ({
		...{ id, kind, name, about: '', game: 'wildheart-last-orders', tags: [], ai: { parts: [] } },
		...{ author: 'Wildheart', version: 1, published: 1, updated: 1, downloads: 2, favourites: 0 },
		...{ access: 'everyone', needs: [], lately: { downloads: 0, favourites: 0 } }
	}));
	await page.route('**/api/workshop/items', (route) => route.fulfill({ json: { items: listed } }));
	for (const { id, file } of items) {
		const checksum = await workshopChecksum(file);
		await page.route(new RegExp(`/api/workshop/items/${id}/(file|download)$`), (route) =>
			route.fulfill({ json: { id, version: 1, file, checksum } })
		);
	}
}

test('New game finds an online script in the sheet without leaving the screen', async ({
	page
}) => {
	await page.goto('/new-game');
	const field = await openCustomSheet(page);
	// One list: the connectors' scripts are in it from the start.
	await connectors(page).getByRole('button').filter({ hasText: 'Big Town' }).tap();
	await expect(sheet(page)).toBeHidden();
	await expect(page).toHaveURL(/\/new-game$/);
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

test('a place narrows the list to its own scripts', async ({ page }, testInfo) => {
	await page.goto('/new-game');
	await openCustomSheet(page);
	await expect(sheet(page).getByRole('region', { name: 'Workshop' })).toBeVisible();
	await lookIn(page, 'On this device');
	await expect(sheet(page)).toContainText('No scripts');
	await expect(sheet(page)).not.toContainText('Big Town');
	await lookIn(page, 'Village Lists');
	await expect(sheet(page).getByRole('button').filter({ hasText: 'Big Town' })).toBeVisible();
	await lookIn(page, 'Everywhere');
	await expect(connectors(page)).toContainText('Big Town');
	await page.screenshot({ path: testInfo.outputPath('choose-a-script.png') });
});

// Trevor, 2026-12-28: a button under Connectors adds more, without leaving the sheet.
test('a connector is added from under Connectors', async ({ page }) => {
	await workshopHolds(page, {
		id: BOTC.item,
		kind: 'connector',
		name: BOTC.file.name,
		file: BOTC.file
	});
	const json = [{ id: '_meta', name: 'Storm Front' }, 'barkeep', 'outlaw'];
	const found = { number: 9, name: 'Storm Front', versions: { '1': json } };
	await answerSite(page, BOTC, (asked) => botcAnswer(asked, [found]));
	await page.goto('/new-game');
	await openCustomSheet(page);
	await sheet(page).getByRole('button', { name: 'Add connectors' }).tap();
	const add = page.getByRole('dialog', { name: 'Add connectors' });
	await add.getByRole('button', { name: 'Add BotC Scripts' }).tap();
	await expect(add.getByRole('button', { name: 'Added' })).toBeDisabled();
	await add.getByRole('button', { name: 'Done' }).tap();
	await expect(add).toBeHidden();
	await expect(connectors(page)).toContainText('Storm Front');
	// With two, each row says which it is from.
	await expect(connectors(page).getByRole('button').filter({ hasText: 'Big Town' })).toContainText(
		'Village Lists'
	);
});

// Trevor, 2026-12-28: what changes is listed, then one press converts and plays.
test('a script of another game is converted, with its converter added on the way', async ({
	page
}) => {
	const converter = {
		kind: 'converter',
		format: 1,
		id: 'old-town',
		name: 'Old Town converter',
		from: 'Old Town',
		fromId: 'old-town',
		to: { id: 'wildheart-last-orders', name: 'Last Orders' },
		pairs: { lampmaker: 'barkeep', ferryman: 'cardcounter', nightcrawler: 'outlaw' }
	};
	await workshopHolds(page, {
		id: 'oldtown12345',
		kind: 'converter',
		name: converter.name,
		file: converter
	});
	await listsHave(page, [
		{ id: '_meta', name: 'Still Water' },
		'lampmaker',
		'ferryman',
		'nightcrawler'
	]);
	await page.goto('/new-game');
	const field = await openCustomSheet(page);
	const row = connectors(page).getByRole('button').filter({ hasText: 'Still Water' });
	await expect(row).toContainText('Needs converting');
	await row.tap();
	const convert = page.getByRole('dialog', { name: 'Convert Still Water' });
	await expect(convert).toContainText('Adds the converter “Old Town converter”.');
	await expect(convert.getByTestId('converter-pairs').getByRole('listitem')).toHaveCount(3);
	await convert.getByRole('button', { name: 'Convert and play' }).tap();
	await expect(sheet(page)).toBeHidden();
	await expect(field).toHaveText('Still Water (Last Orders)');
	await page.goto('/library');
	await expect(
		page.getByTestId('library-table').getByRole('button', { name: /^Old Town converter/ })
	).toBeVisible();
});

test('Import opens from the sheet', async ({ page }) => {
	await page.goto('/new-game');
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
	await connectors(page).getByRole('button').filter({ hasText: 'Big Town' }).tap();
	await expect(sheet(page)).toBeHidden();
	await expect(page.getByRole('heading', { name: 'Big Town', level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/play$/);
});
