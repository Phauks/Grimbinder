import { itemAction } from './library-actions.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { recording } from './recordings.ts';
import { BOTC_VERSION } from './shell.ts';
import { openBoardTheme } from './theme.ts';

// Everything the Workshop puts in the Library is listed there (Trevor, 2026-12-23: "Take a look
// at library to make sure it conforms well"): sound packs, backgrounds and connectors said "In
// your Library" on their pages, and the Library never showed them or let them be deleted.

const shortNights = {
	kind: 'special-rule',
	format: 2,
	id: 'short-nights',
	name: 'Short Nights',
	games: [{ id: 'botc', version: BOTC_VERSION }],
	sources: [{ title: 'Our group', url: 'https://example.com/nights' }],
	setup: { text: ['Nights last two minutes.'] }
};

const list = (page: Page) => page.getByTestId('library-table');
const row = (page: Page, name: string) =>
	list(page).getByRole('button', { name: new RegExp(`^${name}`) });
const pane = (page: Page, name: string) =>
	page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));

async function addFile(page: Page, name: string, file: unknown) {
	await page.getByLabel('Script file').setInputFiles({
		name: 'item.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(file))
	});
	const opened = pane(page, name);
	await expect(opened).toBeVisible();
	return opened;
}

/** Deletes the open item, and sees it leave the list. */
async function deleteOpen(page: Page, name: string) {
	await (await itemAction(pane(page, name), 'Delete')).tap();
	await page
		.getByRole('alertdialog', { name: `Delete ${name}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(row(page, name)).toHaveCount(0);
}

test('a sound pack is a Library item: added from its file, played, used and deleted', async ({
	page
}) => {
	await page.goto('/library');
	const { buffer } = recording('bell.wav');
	const opened = await addFile(page, 'Harbour', {
		kind: 'sound-pack',
		format: 1,
		id: 'harbour',
		name: 'Harbour',
		author: 'Ana',
		sounds: [
			{
				id: 'bell',
				name: 'Dusk bell',
				moment: 'dusk',
				audio: `data:audio/wav;base64,${buffer.toString('base64')}`
			}
		]
	});
	await expect(opened).toContainText('Ana');
	await expect(opened.getByTestId('sound-pack-sounds')).toContainText('Dusk bell');
	await opened.getByRole('button', { name: 'Use for game moments' }).tap();
	await expect(
		page.getByText('Its sounds will now play at the game moments they’re named after')
	).toBeVisible();
	await deleteOpen(page, 'Harbour');
});

test('a background is a Library item: added from its file, put on the board and deleted', async ({
	page
}) => {
	await page.goto('/library');
	const opened = await addFile(page, 'Ember Hearth', {
		id: 'ember-hearth',
		name: 'Ember Hearth',
		scene: { kind: 'moving', id: 'fire', params: {} }
	});
	await expect(opened.getByTestId('library-background-preview')).toBeVisible();
	await opened.getByRole('button', { name: 'Use on the board' }).tap();
	await expect(
		page.getByText('This is now the background of every game you haven’t chosen another for')
	).toBeVisible();
	await deleteOpen(page, 'Ember Hearth');
});

test('a background made of layers is drawn from its file, on its page and on the board', async ({
	page
}) => {
	// A new game and the Theme: longer than a test's usual 30 seconds.
	test.setTimeout(90_000);
	await page.goto('/library');
	const opened = await addFile(page, 'Night snow', {
		id: 'night-snow',
		name: 'Night snow',
		scene: {
			kind: 'layers',
			layers: [
				{ kind: 'colour', name: 'Sky', params: { top: '#1c2a44', bottom: '#0a1020' } },
				{ kind: 'particles', name: 'Snow', params: { look: 'dot', count: 300, size: 12 } }
			]
		}
	});
	await expect(opened.getByTestId('preview-background')).toHaveAttribute('data-layers', '2');
	await expect(opened.locator('canvas')).toBeVisible();
	await opened.getByRole('button', { name: 'Use on the board' }).tap();
	await expect(
		page.getByText('This is now the background of every game you haven’t chosen another for')
	).toBeVisible();

	// Kept on this device, offered beside the app's own with a picture of itself, and on the board.
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('board-background')).toHaveAttribute('data-layers', '2');
	const theme = await openBoardTheme(page, 'Background');
	const tile = theme.locator('[data-library="night-snow"]');
	await expect(tile).toHaveAttribute('aria-pressed', 'true');
	await expect(tile.locator('.swatch')).toHaveAttribute('style', /url\("data:image/);
	await expect(theme.getByTestId('background-now')).toHaveText('Night snow');

	// Customise changes this board's own copy, layer by layer; the Library's stays as it was.
	await theme.getByRole('button', { name: 'Customise Night snow' }).tap();
	const editor = page.getByRole('dialog', { name: 'Customise Night snow' });
	await expect(editor.getByTestId('layer-settings')).toBeVisible();
	await editor.getByRole('button', { name: 'Add a layer' }).tap();
	await page.getByRole('menuitem', { name: 'Glow' }).tap();
	await editor.getByRole('button', { name: 'Confirm' }).tap();
	await expect(editor).toBeHidden();
	await expect(page.getByTestId('board-background')).toHaveAttribute('data-layers', '3');
	await expect(tile).toHaveAttribute('aria-pressed', 'false');
});

test('a connector is a Library item: its site, its switch in Search, and Delete', async ({
	page
}) => {
	await page.goto('/library');
	await page.evaluate(() =>
		localStorage.setItem(
			'grim-games:connectors:library:v1',
			JSON.stringify([
				{
					item: 'abcdefghij',
					version: 1,
					on: true,
					file: {
						id: 'club',
						name: 'Club lists',
						reads: 'scripts',
						url: 'https://example.org/scripts.json'
					}
				}
			])
		)
	);
	await page.reload();
	await row(page, 'Club lists').tap();
	const opened = pane(page, 'Club lists');
	await expect(opened).toContainText('example.org');
	const on = opened.getByRole('checkbox', { name: 'Search its scripts' });
	await expect(on).toBeChecked();
	await opened.getByText('Search its scripts').tap();
	await expect(on).not.toBeChecked();
	await deleteOpen(page, 'Club lists');
	await page.reload();
	await expect(list(page).getByText('No items').first()).toBeVisible();
	await expect(row(page, 'Club lists')).toHaveCount(0);
});

test('a special rule’s buttons, Folder and Tags fit inside its panel beside the list', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/library');
	const opened = await addFile(page, 'Short Nights', shortNights);
	const box = (await page.getByTestId('library-pane').boundingBox())!;
	const inside = async (name: string, target: Locator) => {
		const { x, width } = (await target.boundingBox())!;
		expect(x + width, name).toBeLessThanOrEqual(box.x + box.width);
	};
	await inside('Close', opened.getByRole('button', { name: 'Close', exact: true }));
	await inside('Add', opened.getByRole('button', { name: 'Add', exact: true }));
	const folderChoice = opened.getByTestId('script-labels').getByRole('combobox');
	await inside('Folder', folderChoice);
	const folder = await folderChoice.boundingBox();
	// Beside its name, as every other kind of item has it.
	const label = await opened.getByRole('term').filter({ hasText: 'Folder' }).boundingBox();
	expect(folder!.x).toBeGreaterThan(label!.x + label!.width);
	await expect(folderChoice).toHaveText(/Home/);
});
