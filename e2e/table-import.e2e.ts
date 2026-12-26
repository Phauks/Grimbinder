import { expect, test, type Page } from '@playwright/test';
import { openImport } from './library-actions.ts';
import { expectWayBack } from './shell.ts';

// A Tabletop Simulator table's cards sorted into a game (Trevor, 2026-12-26, picked "A: Cards
// laid out"): its pictures come from where their maker put them, here answered by the test.

const SHEET = 'https://pictures.example/sheet.png';
const card = (CardID: number, Nickname = '', Description = '') => ({
	Name: 'Card',
	CardID,
	Nickname,
	Description
});
const table = {
	SaveName: 'The Frozen Inn',
	TabStates: { 0: { title: 'Rules', body: 'The guests win when the frost is gone.' } },
	ObjectStates: [
		{
			Name: 'Deck',
			Nickname: 'Roles',
			CustomDeck: {
				1: { FaceURL: SHEET, BackURL: 'https://gone.example/back.png', NumWidth: 2, NumHeight: 2 }
			},
			ContainedObjects: [
				card(100, 'Innkeeper', 'You have no ability.'),
				card(100, 'Innkeeper'),
				card(101),
				card(102, 'Cook', 'Each night, choose a guest to feed.')
			]
		},
		{
			Name: 'Bag',
			Nickname: 'Tokens',
			ContainedObjects: [
				{
					Name: 'Custom_Token',
					Nickname: 'Fed',
					Description: 'Cook',
					CustomImage: { ImageURL: 'https://gone.example/fed.png' }
				}
			]
		}
	]
};

async function importTable(page: Page, json: object = table) {
	await page.goto('/library');
	const sheet = await page.screenshot();
	await page.route('https://pictures.example/**', (route) =>
		route.fulfill({
			body: sheet,
			contentType: 'image/png',
			headers: { 'Access-Control-Allow-Origin': '*' }
		})
	);
	await page.route('https://gone.example/**', (route) => route.fulfill({ status: 404 }));
	await openImport(page);
	const box = page.getByRole('dialog', { name: 'Import', exact: true });
	await box.getByTestId('import-text').fill(JSON.stringify(json));
	await box.getByRole('button', { name: 'Confirm' }).tap();
	await page.waitForURL('**/import-table');
}

const tile = (page: Page, name: string) =>
	page.getByTestId('table-import-groups').getByRole('button', { name });
const summary = (page: Page) => page.getByTestId('table-import-summary');
const fields = (page: Page) => page.getByTestId('sort-picture');

/** Closes the card's window, which only a phone has: beside the cards there is none. */
async function closeCard(page: Page) {
	const close = page.getByRole('dialog').getByRole('button', { name: 'Close' });
	if (await close.isVisible()) await close.tap();
}

test("a table's cards are sorted into a draft game, with their pictures", async ({ page }) => {
	await importTable(page);
	await expect(page.getByRole('heading', { name: 'The Frozen Inn', level: 1 })).toBeVisible();
	await expectWayBack(page);
	await expect(summary(page)).toContainText('3 characters');
	await expect(summary(page)).toContainText('1 reminder');
	await expect(summary(page)).toContainText('1 left out');

	await page.getByRole('button', { name: '1 unfinished' }).tap();
	await fields(page).getByRole('textbox', { name: 'Name' }).fill('Frost');
	await fields(page).getByRole('combobox', { name: 'Team' }).tap();
	await page.getByRole('option', { name: 'Evil' }).tap();
	await closeCard(page);
	await expect(tile(page, 'Frost')).toBeVisible();
	await expect(page.getByRole('button', { name: '0 unfinished' })).toBeDisabled();

	await page.reload();
	await expect(tile(page, 'Frost')).toBeVisible();
	await page.getByRole('button', { name: 'Make draft' }).tap();
	await page.waitForURL('**/build-game');
	await expect(page.getByText('Draft ready')).toBeVisible();

	const file = await page.evaluate(
		() => JSON.parse(localStorage.getItem('grim-games:mode-builder:v1')!).file
	);
	expect(file).toMatchObject({
		name: 'The Frozen Inn',
		about: 'Rules\n\nThe guests win when the frost is gone.',
		characters: [
			{ name: 'Innkeeper', team: 'good', special: [{ name: 'bag-duplicate' }] },
			{ name: 'Frost', team: 'evil' },
			{ name: 'Cook', reminders: ['Fed'] }
		]
	});
	for (const character of file.characters) expect(character.image).toMatch(/^data:image\//);
});

test('a whole deck is set at once, and another table asks before it replaces this one', async ({
	page
}) => {
	await importTable(page);
	const deck = page.getByRole('combobox', { name: 'Everything in Roles' });
	await deck.tap();
	await page.getByRole('option', { name: 'Leave all out' }).tap();
	await expect(summary(page)).toContainText('0 characters');
	await expect(page.getByRole('button', { name: 'Make draft' })).toBeDisabled();

	await importTable(page, { ...table, TabStates: {} });
	const asks = page.getByRole('alertdialog', { name: 'Sort The Frozen Inn instead?' });
	await asks.getByRole('button', { name: 'Cancel' }).tap();
	await expect(summary(page)).toContainText('0 characters');
});
