import { GAME_VERSION } from './shell.ts';
import { expect, test, type Page } from '@playwright/test';
import {
	itemAction,
	libraryAdd,
	libraryItem as pane,
	libraryTable as table,
	newFolder,
	rowAction
} from './library-actions.ts';
import { pageAction } from './page-actions.ts';
import { pickOption } from './new-game.ts';
import { botcHas } from './script-sites.ts';
import { addGameFiles } from './game-files.ts';

// Trevor (2026-10-16): a Library tab with every script the user has saved or made, folders and
// tags for them ("favorite", "wanna try", "stupid fun"). Trevor (2026-10-18): held like files in
// a file manager, with a sidebar, a table, drag and drop, and the open item to the right.

const homebrew = [
	{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
	'barkeep',
	'cardcounter',
	'folkhero',
	'apothecary',
	'outlaw'
];

const row = (page: Page, name: string | RegExp = 'Storm Front') =>
	table(page).getByRole('button', {
		name: typeof name === 'string' ? new RegExp(`^${name}`) : name
	});
const crumbs = (page: Page) => page.getByRole('navigation', { name: 'Folder path' });
/** Folders and tags: beside the list, or on a phone in the sheet its Folders button opens. */
const sidebar = (page: Page) => page.getByTestId('library-sidebar');
async function openSidebar(page: Page) {
	const button = page.getByRole('button', { name: /^Folders and tags/ });
	await expect(sidebar(page).or(button)).toBeVisible();
	if (await button.isVisible()) await button.tap();
	await expect(sidebar(page)).toBeVisible();
	return sidebar(page);
}
/** A phone's sheet goes; the sidebar beside a list stays. */
async function closeSidebar(page: Page) {
	const sheet = page.getByRole('dialog', { name: 'Folders and tags' });
	if (!(await sheet.isVisible())) return;
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}
/** Back at the top level, where the folder path isn't shown on a phone. */
async function expectAtHome(page: Page) {
	await expect(crumbs(page).getByRole('button')).toHaveCount(0);
}
/** Kinds and Campaigns are one drop-down (Trevor, 2026-11-14). */
async function showKind(page: Page, name: string) {
	// The first tap can land while the search box is still giving up focus, and on a busy runner
	// the list can close again before its option is tapped: pickOption tries again.
	await pickOption(page, page.getByRole('combobox', { name: 'Kinds' }), name);
}

async function addScript(page: Page, script: unknown[] = homebrew) {
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(script))
	});
	const name = (script[0] as { name: string }).name;
	const opened = pane(page, name);
	await expect(opened).toBeVisible();
	return opened;
}

async function addStormFront(page: Page) {
	return addScript(page);
}

/** The search is always over the list (Trevor, 2026-12-23, option A). */
const search = (page: Page, text: string) =>
	page.getByRole('searchbox', { name: 'Search the Library' }).fill(text);

async function noSidewaysScroll(page: Page) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

test('scripts sit in folders like files, and folders open, nest, move and delete', async ({
	page
}) => {
	// Trevor (2026-10-17): "hold scripts like files in a file manager".
	await page.goto('/library');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library');
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	await expect(row(page)).toBeVisible();

	// A new folder is listed where it was made, not opened (Trevor, 2026-10-18); the
	// breadcrumb leads back.
	await newFolder(page, 'Club night');
	await expectAtHome(page);
	await row(page, 'Club night').tap();
	await expect(crumbs(page)).toHaveText(/\/\s*Club night/);
	await expect(table(page)).toContainText('No items');
	await newFolder(page, 'Teensy');
	await expect(crumbs(page)).toHaveText(/\/\s*Club night$/);
	await expect(row(page, 'Teensy')).toBeVisible();
	await crumbs(page).getByRole('button', { name: 'Home' }).tap();
	await expect(row(page, 'Club night')).toContainText('1 item');
	// The sidebar lists every folder with what it holds, and folders inside one fold away.
	await openSidebar(page);
	await expect(sidebar(page).getByRole('button', { name: 'Teensy' })).toBeVisible();
	await expect(sidebar(page).getByRole('button', { name: /^Club night/ })).toContainText('1');
	await sidebar(page).getByRole('button', { name: 'Folders in Club night' }).tap();
	await expect(sidebar(page).getByRole('button', { name: /^Teensy/ })).toHaveCount(0);
	await sidebar(page).getByRole('button', { name: 'Folders in Club night' }).tap();
	await expect(sidebar(page).getByRole('button', { name: /^Teensy/ })).toBeVisible();
	await closeSidebar(page);
	await noSidewaysScroll(page);

	// A script goes in any folder from its own details.
	await row(page).tap();
	const script = pane(page, 'Storm Front');
	await script.getByRole('combobox', { name: 'Folder' }).tap();
	await page.getByRole('option', { name: 'Club night / Teensy', exact: true }).tap();
	await script.getByRole('button', { name: 'Close' }).tap();
	await expect(row(page)).toHaveCount(0);
	await row(page, 'Club night').tap();
	await row(page, 'Teensy').tap();
	await expect(row(page)).toBeVisible();

	// Search finds items in every folder and says where each one is.
	await crumbs(page).getByRole('button', { name: 'Home' }).tap();
	await search(page, 'barkeep');
	await expect(row(page)).toContainText('Club night / Teensy');
	await page.getByRole('searchbox', { name: 'Search the Library' }).fill('');

	// Kept on the device.
	await page.reload();
	await row(page, 'Club night').tap();
	await row(page, 'Teensy').tap();

	await expect(row(page)).toBeVisible();

	// Rename, then move it to the top level, both from where it is listed.
	await crumbs(page).getByRole('button', { name: 'Club night' }).tap();
	await (await rowAction(page, 'Teensy', 'Rename')).tap();
	const rename = page.getByRole('dialog', { name: 'Rename' });
	await rename.getByRole('textbox', { name: 'Name' }).fill('Small games');
	await rename.getByRole('button', { name: 'Confirm' }).tap();
	await (await rowAction(page, 'Small games', 'Move')).tap();
	const move = page.getByRole('dialog', { name: 'Move Small games' });
	await move.getByRole('combobox', { name: 'Move to' }).tap();
	await expect(page.getByRole('option', { name: 'Club night / Small games' })).toHaveCount(0);
	await page.getByRole('option', { name: 'Home', exact: true }).tap();
	await move.getByRole('button', { name: 'Confirm' }).tap();
	await expect(row(page, 'Small games')).toHaveCount(0);
	await crumbs(page).getByRole('button', { name: 'Home' }).tap();

	// Deleting a folder asks, and what it held moves up a level.
	await (await rowAction(page, 'Small games', 'Delete')).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Delete folder?' });
	await expect(confirm).toContainText('Everything in it moves to Home.');
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(row(page, 'Small games')).toHaveCount(0);
	await expect(row(page)).toBeVisible();
	await expect(row(page, 'Club night')).toContainText('0 items');
});

test('one tap opens a folder or an item, and the rest is under its ⋯', async ({ page }) => {
	// Trevor (2026-12-23) picked "A: It opens the item": one tap opens, every row has a ⋯ with
	// its actions in words. It replaces his double click of 2026-10-18.
	await page.goto('/library');
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	await newFolder(page, 'Club night');
	// The row says what it is.
	await expect(row(page)).toContainText('Script by Trevor');

	await row(page).tap();
	await expect(pane(page, 'Storm Front')).toBeVisible();
	await pane(page, 'Storm Front').getByRole('button', { name: 'Close' }).tap();
	await row(page, 'Club night').tap();
	await expect(crumbs(page)).toHaveText(/\/\s*Club night$/);
	await crumbs(page).getByRole('button', { name: 'Home' }).tap();

	// A script's ⋯ has everything its window has, and Open.
	const deleting = await rowAction(page, 'Storm Front', 'Delete');
	await expect(page.getByRole('menuitem')).toHaveText([
		'Open',
		'Play',
		'Edit',
		'Rename',
		'Print',
		'Share',
		'Download',
		'Publish to the Workshop',
		'Languages',
		'Change kind',
		'Folder and tags',
		'Delete'
	]);
	await deleting.tap();
	const sure = page.getByRole('alertdialog', { name: 'Remove script?' });
	await sure.getByRole('button', { name: 'Cancel' }).tap();
	await expect(sure).toBeHidden();
	await expect(row(page)).toBeVisible();

	// Moved without opening it.
	await (await rowAction(page, 'Storm Front', 'Folder and tags')).tap();
	const labels = page.getByRole('dialog', { name: 'Folder and tags' });
	await pickOption(page, labels.getByRole('combobox', { name: 'Folder' }), 'Club night');
	await page.keyboard.press('Escape');
	await expect(labels).toBeHidden();
	await expect(row(page, 'Club night')).toContainText('1 item');

	// F2 on a folder row renames it too; a name already used beside it is refused.
	await newFolder(page, 'Done');
	await row(page, 'Club night').focus();
	await page.keyboard.press('F2');
	const dialog = page.getByRole('dialog', { name: 'Rename' });
	await dialog.getByRole('textbox', { name: 'Name' }).fill('Done');
	await expect(dialog.getByText('That name is already taken.')).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await dialog.getByRole('button', { name: 'Cancel' }).tap();
});

test('Select several moves, tags and deletes the ticked items at once', async ({ page }) => {
	// Trevor (2026-12-23), with option A: bulk changes have their own mode, so a tap can open.
	await page.goto('/library');
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	for (const name of ['Pocket Storm', 'Long Winter']) {
		const script = [
			{ id: '_meta', name },
			'outlaw',
			name === 'Long Winter' ? 'cardcounter' : 'folkhero'
		];
		await (await addScript(page, script)).getByRole('button', { name: 'Close' }).tap();
	}
	await newFolder(page, 'Club night');
	const top = () =>
		row(page, 'Club night').evaluate((r) => r.getBoundingClientRect().top + scrollY);
	const before = await top();

	const tick = (name: string) =>
		table(page).getByRole('checkbox', { name: new RegExp(`^${name}`) });
	const bar = page.getByTestId('library-selected');
	const start = async () => (await pageAction(page, 'Select several')).tap();
	await start();
	await expect(bar).toContainText('0 selected');
	await expect(bar.getByRole('button', { name: 'Move' })).toBeDisabled();
	// Nothing moves under the finger.
	expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
	await noSidewaysScroll(page);
	await tick('Storm Front').tap();
	await tick('Pocket Storm').tap();
	await expect(tick('Pocket Storm')).toBeChecked();
	await expect(bar).toContainText('2 selected');

	// One tag on both: on for all, then off for all.
	await bar.getByRole('button', { name: 'Tags' }).tap();
	const tagging = page.getByRole('dialog', { name: 'Tag 2 items' });
	await tagging.getByPlaceholder('New tag').fill('Favourite');
	await tagging.getByPlaceholder('New tag').press('Enter');
	const favourite = tagging.getByRole('button', { name: 'Favourite', exact: true });
	await expect(favourite).toHaveAttribute('aria-pressed', 'true');
	await tagging.getByRole('button', { name: 'Close' }).tap();

	await bar.getByRole('button', { name: 'Move' }).tap();
	const moving = page.getByRole('dialog', { name: 'Move 2 items' });
	await pickOption(page, moving.getByRole('combobox', { name: 'Move to' }), 'Club night');
	await moving.getByRole('button', { name: 'Confirm' }).tap();
	await expect(bar).toBeHidden();
	await expect(row(page, 'Club night')).toContainText('2 items');
	await expect(row(page, 'Long Winter')).toBeVisible();

	// A folder still opens while selecting, and Delete asks once for them all.
	await start();
	await row(page, 'Club night').tap();
	await tick('Storm Front').tap();
	await tick('Pocket Storm').tap();
	await bar.getByRole('button', { name: 'Delete 2 items' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete 2 items?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(table(page)).toContainText('No items');
	await crumbs(page).getByRole('button', { name: 'Home' }).tap();
	await expect(row(page, 'Club night')).toContainText('0 items');
	await expect(row(page, 'Long Winter')).toBeVisible();
});

test('+ adds anything: a file, a new script, character or game, a folder', async ({ page }) => {
	// Trevor (2026-12-23), with option A: the + only imported files.
	await page.goto('/library');
	await libraryAdd(page, 'New folder');
	await expect(page.getByRole('menuitem')).toHaveText([
		'Import a file or link',
		'Find in the Workshop',
		'New script',
		'New character',
		'New game or mode',
		'New table game',
		'New background',
		'New laurel',
		'New collection',
		'New nomination clock',
		'New dice set',
		'New data pack',
		'New folder'
	]);
	// A character is made over the Library, then listed and opened there.
	await (await libraryAdd(page, 'New character')).tap();
	const builder = page.getByRole('dialog', { name: 'New character' });
	await builder.getByTestId('character-name').fill('Lamp Keeper');
	await builder.getByTestId('character-ability').fill('Each night, learn something.');
	await builder.getByRole('button', { name: 'Confirm' }).tap();
	await pane(page, 'Lamp Keeper').getByRole('button', { name: 'Close' }).tap();
	await expect(row(page, 'Lamp Keeper')).toContainText('Character · Citizen');
});

// Trevor (2026-10-22): "add a download button to the library next to the other buttons".
test('Download saves an item as a file from its row', async ({ page }) => {
	await page.goto('/library');
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	const download = await rowAction(page, 'Storm Front', 'Download');
	const saving = page.waitForEvent('download');
	await download.tap();
	const file = await saving;
	expect(file.suggestedFilename()).toBe('storm-front.json');
	const text = await (await file.createReadStream()).toArray();
	expect(JSON.parse(Buffer.concat(text).toString())).toEqual(homebrew);
});

test('tags live in the sidebar: add, filter by, delete; and a script can be removed', async ({
	page
}) => {
	// Trevor (2026-10-18): tags in "the left side bar of the file nav".
	await page.goto('/library');
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	await newFolder(page, 'Club night');
	await noSidewaysScroll(page);

	const side = await openSidebar(page);
	const tags = side.getByRole('list', { name: 'Tags' });
	// Compact (Trevor, 2026-10-18: "it is so big"): New tag and Manage tags open dialogs.
	await side.getByRole('button', { name: 'New tag' }).tap();
	const naming = page.getByRole('dialog', { name: 'New tag' });
	await naming.getByPlaceholder('New tag').fill('Stupid fun');
	await naming.getByPlaceholder('New tag').press('Enter');
	await expect(naming).toHaveCount(0);
	await side.getByRole('button', { name: 'New tag' }).tap();
	await naming.getByPlaceholder('New tag').fill('stupid FUN');
	await expect(naming.getByText('That name is already taken.')).toBeVisible();
	// What is typed looks like the tag it makes (Trevor, 2026-10-18: the same font).
	const fontOf = (el: Element) => getComputedStyle(el).fontFamily;
	const typedFont = await naming.getByPlaceholder('New tag').evaluate(fontOf);
	await naming.getByPlaceholder('New tag').fill('Wanna try');
	await naming.getByRole('button', { name: 'Add' }).tap();
	await expect(tags.getByRole('listitem')).toHaveText(['Stupid fun', 'Wanna try']);
	expect(await tags.getByRole('button', { name: 'Stupid fun', exact: true }).evaluate(fontOf)).toBe(
		typedFont
	);
	await closeSidebar(page);

	// An item sits in one folder and carries any tags.
	await row(page).tap();
	const script = pane(page, 'Storm Front');
	await script.getByRole('combobox', { name: 'Folder' }).tap();
	await page.getByRole('option', { name: 'Club night' }).tap();
	const fun = script.getByRole('button', { name: 'Stupid fun', exact: true });
	await fun.tap();
	await expect(fun).toHaveAttribute('aria-pressed', 'true');
	// Every saved script opens in the Script builder (Trevor, 2026-10-17).
	await expect(script.getByRole('button', { name: 'Edit', exact: true })).toBeEnabled();
	await expect(script.getByTestId('script-sheet')).toContainText('Barkeep');
	await script.getByRole('button', { name: 'Close' }).tap();

	// A tag in the sidebar shows what carries it, from every folder.
	await openSidebar(page);
	await tags.getByRole('button', { name: 'Wanna try', exact: true }).tap();
	await expect(row(page)).toHaveCount(0);
	await tags.getByRole('button', { name: 'Wanna try', exact: true }).tap();
	await tags.getByRole('button', { name: 'Stupid fun', exact: true }).tap();
	await closeSidebar(page);
	await expect(row(page)).toContainText('Club night');
	await page.reload();
	await expect(row(page)).toHaveCount(0);

	// Deleting a tag, in Manage tags, asks, then takes it off the item, which stays.
	await openSidebar(page);
	await side.getByRole('button', { name: 'Manage tags' }).tap();
	const manage = page.getByRole('dialog', { name: 'Manage tags' });
	await manage.getByRole('button', { name: 'Delete Stupid fun' }).tap();
	const confirmTag = page.getByRole('alertdialog', { name: 'Delete tag?' });
	await expect(confirmTag).toContainText('from 1 item');
	await confirmTag.getByRole('button', { name: 'Confirm' }).tap();
	await manage.getByRole('button', { name: 'Close' }).tap();
	await expect(tags.getByRole('listitem')).toHaveText(['Wanna try']);
	await closeSidebar(page);

	// Removing a script asks first.
	await row(page, 'Club night').tap();
	await row(page).tap();
	await expect(script.getByRole('button', { name: 'Stupid fun', exact: true })).toHaveCount(0);
	await (await itemAction(script, 'Delete')).tap();
	await page
		.getByRole('alertdialog', { name: 'Remove script?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(row(page)).toHaveCount(0);
	await expect(table(page)).toContainText('No items');
});

test('a saved script can be renamed in the Library and still knows where it came from', async ({
	page
}) => {
	// Trevor (2026-10-18): "allow renaming scripts saved in library (but still remember source)".
	await page.goto('/library');
	const script = await addStormFront(page);
	await (await itemAction(script, 'Rename')).tap();
	const naming = page.getByRole('dialog', { name: 'Rename script' });
	await naming.getByRole('textbox', { name: 'Name' }).fill('Club storm');
	await naming.getByRole('textbox', { name: 'Name' }).press('Enter');
	await expect(pane(page, 'Club storm')).toBeVisible();
	await pane(page, 'Club storm').getByRole('button', { name: 'Close' }).tap();
	await expect(row(page, 'Club storm')).toBeVisible();
	await page.reload();
	await expect(row(page, 'Club storm')).toBeVisible();
	// Its own name still finds it.
	await search(page, 'storm front');
	await expect(row(page, 'Club storm')).toBeVisible();

	// Empty Campaigns look like the rest: the same table, saying None (Trevor, 2026-10-18).
	await showKind(page, 'Campaigns');
	await expect(page.getByTestId('library-campaigns').getByRole('table')).toContainText(
		'No campaigns'
	);
});

test('a script added inside an open folder goes in that folder', async ({ page }) => {
	await page.goto('/library');
	await newFolder(page, 'Club night');
	await row(page, 'Club night').tap();
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	await expect(row(page)).toBeVisible();
	await crumbs(page).getByRole('button', { name: 'Home' }).tap();
	await expect(row(page)).toHaveCount(0);
});

test('a row dragged onto a folder moves into it, by touch too', async ({ page }) => {
	// Trevor (2026-10-18): "drag and drop files around into folders". A held touch drags.
	await page.goto('/library');
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	await newFolder(page, 'Club night');
	// Touches land on the screen, so the rows must be on it.
	await row(page).scrollIntoViewIfNeeded();

	const from = await row(page).boundingBox();
	const to = await row(page, 'Club night').boundingBox();
	if (!from || !to) throw new Error('rows not laid out');
	const cdp = await page.context().newCDPSession(page);
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
		cdp.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: type === 'touchEnd' ? [] : [{ x, y }]
		});
	const start = { x: from.x + 40, y: from.y + from.height / 2 };
	const end = { x: to.x + 40, y: to.y + to.height / 2 };
	await touch('touchStart', start.x, start.y);
	await page.waitForTimeout(600);
	for (let i = 1; i <= 8; i++) {
		await touch(
			'touchMove',
			start.x + ((end.x - start.x) * i) / 8,
			start.y + ((end.y - start.y) * i) / 8
		);
	}
	await expect(row(page, 'Club night')).toHaveAttribute('data-drop-over', '');
	await touch('touchEnd', end.x, end.y);

	await expect(row(page)).toHaveCount(0);
	await expect(row(page, 'Club night')).toContainText('1 item');
	// No item opened: the drag's release isn't a tap.
	await expect(pane(page, 'Storm Front')).toHaveCount(0);
	await row(page, 'Club night').tap();
	await expect(row(page)).toBeVisible();
});

test('characters and character collections are Library items too', async ({ page }) => {
	// Trevor (2026-10-18): "designate files as scripts, characters, or character collections".
	await page.goto('/character-builder');
	await page.getByTestId('character-name').fill('Lamp Keeper');
	await page.getByTestId('character-ability').fill('Each night, learn something.');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	await page.goto('/library');
	await showKind(page, 'Characters');
	await expect(table(page).locator('tbody tr')).toHaveCount(1);
	await row(page, 'Lamp Keeper').tap();
	const character = pane(page, 'Lamp Keeper');
	await expect(character.getByTestId('library-character')).toContainText('learn something');

	// A collection is a named set of characters, official or the user's own.
	await character.getByRole('button', { name: 'Close' }).tap();
	await (await libraryAdd(page, 'New collection')).tap();
	const naming = page.getByRole('dialog', { name: 'New collection' });
	await naming.getByRole('textbox', { name: 'Name' }).fill('Lamp set');
	await naming.getByRole('textbox', { name: 'Name' }).press('Enter');
	const collection = pane(page, 'Lamp set');
	await expect(collection.getByTestId('library-collection')).toContainText('No characters');
	await collection.getByRole('button', { name: 'Choose characters' }).tap();
	const choose = page.getByRole('dialog', { name: 'Choose characters' });
	await choose
		.getByRole('button', { name: /^Card Counter/ })
		.first()
		.tap();
	await choose
		.getByRole('button', { name: /^Lamp Keeper/ })
		.first()
		.tap();
	await choose.getByRole('button', { name: 'Close', exact: true }).tap();
	const members = collection.getByRole('list', { name: 'Characters' });
	await expect(members.getByRole('listitem')).toHaveCount(2);
	await expect(members).toContainText('Card Counter');
	await expect(members).toContainText('Lamp Keeper');
	await collection.getByRole('button', { name: 'Close' }).tap();

	await showKind(page, 'Character Collections');
	await expect(row(page, 'Lamp set')).toContainText('2 characters');
	await page.reload();
	await showKind(page, 'Everything');
	await expect(row(page, 'Lamp set')).toBeVisible();
	await expect(row(page, 'Lamp Keeper')).toBeVisible();

	// Deleting a collection asks; its characters stay.
	await row(page, 'Lamp set').tap();
	await (await itemAction(collection, 'Delete')).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete collection?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(row(page, 'Lamp set')).toHaveCount(0);
	await expect(row(page, 'Lamp Keeper')).toBeVisible();

	// A character opens in the Character builder, over the Library, from its header.
	await row(page, 'Lamp Keeper').tap();
	await character.getByRole('button', { name: 'Edit', exact: true }).tap();
	const builder = page.getByRole('dialog', { name: 'Edit character' });
	await expect(builder.getByTestId('character-name')).toHaveValue('Lamp Keeper');
	await expect(page).toHaveURL(/\/library/);
});

test('a script saved without a name is named after the time it was saved', async ({ page }) => {
	// Trevor (2026-10-18): "do not allow uploading or saving a file without a name. if no name,
	// assign timestamp name".
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'nameless.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify([{ id: '_meta', name: '' }, 'cardcounter', 'outlaw']))
	});
	const timeName = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
	await expect(
		page.getByRole('dialog', { name: timeName }).or(page.getByRole('region', { name: timeName }))
	).toBeVisible();
});

test('New folder makes "New folder" at once, marked in the list, numbered when the name is taken', async ({
	page
}) => {
	// Trevor (2026-10-23): "when creating a new folder, just create, and name new folder".
	await page.goto('/library');
	await (await libraryAdd(page, 'New folder')).tap();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(table(page).locator('tr.selected')).toContainText('New folder');
	await (await libraryAdd(page, 'New folder')).tap();
	await expect(table(page).locator('tr.selected')).toContainText('New folder 2');
	await expect(row(page, /^New folder(?! 2)/)).toBeVisible();
	await expect(await rowAction(page, 'New folder 2', 'Rename')).toBeEnabled();
});

test('the sidebar’s folders and tags fold away, and folders are made there', async ({ page }) => {
	// Trevor (2026-10-18): "allow collapsing of folders, kind, and tags" and "move add folder
	// button into left sidebar, in nav area". Kinds became one drop-down (Trevor, 2026-11-14).
	await page.goto('/library');
	await newFolder(page, 'Club night');
	const nav = await openSidebar(page);
	await expect(nav.getByRole('button', { name: 'New folder', exact: true })).toBeVisible();
	await expect(nav.getByRole('button', { name: /^Club night/ })).toBeVisible();

	for (const [group, inside] of [
		['Folders', /^Club night/],
		['Tags', 'New tag']
	] as const) {
		const head = nav.getByRole('button', { name: group, exact: true });
		await expect(head).toHaveAttribute('aria-expanded', 'true');
		await head.tap();
		await expect(head).toHaveAttribute('aria-expanded', 'false');
		if (group !== 'Tags') await expect(nav.getByRole('button', { name: inside })).toBeHidden();
	}
	// Remembered on this device.
	await page.reload();
	await openSidebar(page);
	const folders = nav.getByRole('button', { name: 'Folders', exact: true });
	await expect(folders).toHaveAttribute('aria-expanded', 'false');
	await folders.tap();
	await expect(nav.getByRole('button', { name: /^Club night/ })).toBeVisible();
	// A folder chosen there opens, and a phone's sheet makes way for it.
	await nav.getByRole('button', { name: /^Club night/ }).tap();
	await expect(page.getByRole('dialog', { name: 'Folders and tags' })).toHaveCount(0);
	await expect(crumbs(page)).toHaveText(/\/\s*Club night$/);
});

test('kinds and Campaigns are one drop-down, and on a phone the list starts near the top', async ({
	page
}, testInfo) => {
	// Trevor (2026-11-14, option A): a short sidebar, so the list keeps its room and on a
	// phone shows first.
	await page.goto('/library');
	await expect(table(page)).toBeVisible();
	if (testInfo.project.name === 'phone') {
		// Folders and tags are a sheet, not a block over the list (Trevor, 2026-12-23).
		await expect(sidebar(page)).toHaveCount(0);
		const top = await table(page).evaluate((t) => t.getBoundingClientRect().top);
		expect(top).toBeLessThan(page.viewportSize()!.height / 3);
	}
	const kinds = page.getByRole('combobox', { name: 'Kinds' });
	await expect(kinds).toHaveText(/Everything/);
	await kinds.tap();
	await expect(page.getByRole('option')).toHaveText([
		'Everything',
		'Scripts',
		'Characters',
		'Character Collections',
		'Collections',
		'Games',
		'Game modes',
		'Special rules',
		'Art packs',
		'Achievements',
		'Laurels',
		'Laurel motions',
		'Info token sets',
		'Themes',
		'Nomination clocks',
		'Tables',
		'Dice sets',
		'Sound packs',
		'Data packs',
		'Backgrounds',
		'Connectors',
		'Converters',
		'Campaigns'
	]);
	await page.getByRole('option', { name: 'Campaigns', exact: true }).tap();
	await expect(page.getByTestId('library-campaigns')).toBeVisible();
	await expect(kinds).toHaveText(/Campaigns/);
	await noSidewaysScroll(page);
});

test('an item changes kind, told first what won’t carry over', async ({ page }) => {
	// Trevor (2026-10-18): "allow changing type of file from character collection to script or
	// character, but note if being changed to incompatible format".
	await page.goto('/library');
	await (await libraryAdd(page, 'New collection')).tap();
	const naming = page.getByRole('dialog', { name: 'New collection' });
	await naming.getByRole('textbox', { name: 'Name' }).fill('Lamp set');
	await naming.getByRole('textbox', { name: 'Name' }).press('Enter');
	const collection = pane(page, 'Lamp set');
	await collection.getByRole('button', { name: 'Choose characters' }).tap();
	const choose = page.getByRole('dialog', { name: 'Choose characters' });
	await choose
		.getByRole('button', { name: /^Card Counter/ })
		.first()
		.tap();
	await choose
		.getByRole('button', { name: /^Outlaw/ })
		.first()
		.tap();
	await choose.getByRole('button', { name: 'Close', exact: true }).tap();

	// Into a script: everything carries over.
	await (await itemAction(collection, 'Change kind')).tap();
	let dialog = page.getByRole('dialog', { name: 'Change kind' });
	await expect(dialog.getByRole('combobox', { name: 'New kind' })).toContainText('Script');
	await expect(dialog).toContainText('Everything carries over.');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	const script = pane(page, 'Lamp set');
	await expect(script.getByTestId('script-details')).toBeVisible();

	// Into a character: official characters can't become one, so it says why and won't go.
	await (await itemAction(script, 'Change kind')).tap();
	dialog = page.getByRole('dialog', { name: 'Change kind' });
	await dialog.getByRole('combobox', { name: 'New kind' }).tap();
	await page.getByRole('option', { name: 'Character', exact: true }).tap();
	await expect(dialog).toContainText('It has no custom characters');
	await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();

	// Back into a collection.
	await dialog.getByRole('combobox', { name: 'New kind' }).tap();
	await page.getByRole('option', { name: 'Character Collection', exact: true }).tap();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(
		pane(page, 'Lamp set').getByRole('list', { name: 'Characters' }).getByRole('listitem')
	).toHaveCount(2);
	// The one item, not a copy beside the old one.
	await pane(page, 'Lamp set').getByRole('button', { name: 'Close' }).tap();
	await expect(row(page, 'Lamp set')).toHaveCount(1);
});

test.describe('in a computer window', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test('the open item sits to the right, and a row drags onto a sidebar folder', async ({
		page
	}) => {
		// Trevor (2026-10-18): "open it to the right side, not as a modal".
		await page.goto('/library');
		await addStormFront(page);
		await addScript(page, [
			{ id: '_meta', name: 'Pocket Storm' },
			'cardcounter',
			'folkhero',
			'outlaw'
		]);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(pane(page, 'Pocket Storm')).toBeVisible();
		// Another row swaps what the pane shows; nothing to close first.
		await row(page).click();
		await expect(pane(page, 'Storm Front').getByTestId('script-sheet')).toContainText('Barkeep');
		// One main button, Edit, and the rest in words under ⋯ (Trevor, 2026-12-23).
		const buttons = pane(page, 'Storm Front').getByTestId('library-item-actions');
		await expect(buttons.getByRole('button')).toHaveText(['Play', 'Edit', '']);
		await itemAction(pane(page, 'Storm Front'), 'Print');
		await page.keyboard.press('Escape');
		await expect(table(page).locator('tr.selected')).toContainText('Storm Front');

		await newFolder(page, 'Club night');
		const target = sidebar(page).getByRole('button', { name: 'Club night' });
		await row(page).hover();
		await page.mouse.down();
		await target.hover({ force: true });
		await expect(target).toHaveAttribute('data-drop-over', '');
		await page.mouse.up();
		await expect(row(page)).toHaveCount(0);
		await target.click();
		await expect(row(page)).toBeVisible();
		await noSidewaysScroll(page);
	});

	test('sidebar folders drag onto other folders, by mouse or touch, but never into themselves', async ({
		page
	}) => {
		// Trevor (2026-10-18): "allow dragging and dropping folders in the left side bar".
		await page.goto('/library');
		await addStormFront(page);
		await newFolder(page, 'Club night');
		await newFolder(page, 'Done');
		const folder = (name: string) =>
			sidebar(page).getByRole('button', { name: new RegExp(`^${name}`) });
		const top = sidebar(page).getByRole('button', { name: /^Home/ });

		// A mouse drags Done into Club night: it nests, and its caret appears.
		await folder('Done').hover();
		await page.mouse.down();
		await folder('Club night').hover({ force: true });
		await expect(folder('Club night')).toHaveAttribute('data-drop-over', '');
		await page.mouse.up();
		await expect(
			sidebar(page).getByRole('button', { name: 'Folders in Club night' })
		).toBeVisible();
		await expect(sidebar(page).locator('li.folder', { hasText: 'Done' })).toHaveCSS('--depth', '1');

		// A held touch drags Club night onto Done, inside it: it stays put and says why.
		const from = await folder('Club night').boundingBox();
		const to = await folder('Done').boundingBox();
		if (!from || !to) throw new Error('folders not laid out');
		const cdp = await page.context().newCDPSession(page);
		const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
			cdp.send('Input.dispatchTouchEvent', {
				type,
				touchPoints: type === 'touchEnd' ? [] : [{ x, y }]
			});
		const start = { x: from.x + 40, y: from.y + from.height / 2 };
		const end = { x: to.x + 60, y: to.y + to.height / 2 };
		await touch('touchStart', start.x, start.y);
		await page.waitForTimeout(600);
		for (let i = 1; i <= 6; i++) {
			await touch(
				'touchMove',
				start.x + ((end.x - start.x) * i) / 6,
				start.y + ((end.y - start.y) * i) / 6
			);
		}
		await touch('touchEnd', end.x, end.y);
		await expect(page.getByText('Club night can’t go inside itself.')).toBeVisible();
		await expect(sidebar(page).locator('li.folder', { hasText: 'Club night' })).toHaveCSS(
			'--depth',
			'0'
		);
		// The drag's release didn't open the folder either.
		await expectAtHome(page);

		// Onto the Library at the top, Done comes back out.
		await folder('Done').hover();
		await page.mouse.down();
		await top.hover({ force: true });
		await expect(top).toHaveAttribute('data-drop-over', '');
		await page.mouse.up();
		await expect(sidebar(page).getByRole('button', { name: 'Folders in Club night' })).toHaveCount(
			0
		);
		await expect(sidebar(page).locator('li.folder', { hasText: 'Done' })).toHaveCSS('--depth', '0');
	});

	test('Preview shows or hides the pane, and any item opens in a window', async ({ page }) => {
		// Trevor (2026-10-18): "add a preview button ... regardless, you should be able to click
		// into a file to see its contents in a modal".
		await page.goto('/library');
		await addStormFront(page);
		const toggle = page.getByRole('button', { name: 'Preview', exact: true });
		await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		// One line of headers beside the pane (Trevor's screenshot had Tags wrapping under).
		const tops = await table(page)
			.locator('thead th')
			.evaluateAll((cells) =>
				cells.flatMap((c) => {
					const box = c.getBoundingClientRect();
					return box.width > 0 ? [Math.round(box.top)] : [];
				})
			);
		expect(new Set(tops).size).toBe(1);

		// From the preview, Open puts the same item in a window; closing it keeps the preview.
		await pane(page, 'Storm Front').getByRole('button', { name: 'Open in a window' }).click();
		const window = page.getByRole('dialog', { name: 'Storm Front' });
		await expect(window.getByTestId('script-sheet')).toContainText('Barkeep');
		await window.getByRole('button', { name: 'Close' }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Storm Front' })).toBeVisible();
		// A double-click opens the window too.
		await row(page).dblclick();
		await expect(window).toBeVisible();
		await window.getByRole('button', { name: 'Close' }).click();

		// Off: no pane, the list takes the room, and a tap opens the window. Remembered.
		const listWidth = await table(page).evaluate((t) => t.getBoundingClientRect().width);
		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-pressed', 'false');
		await expect(page.getByTestId('library-pane')).toHaveCount(0);
		expect(await table(page).evaluate((t) => t.getBoundingClientRect().width)).toBeGreaterThan(
			listWidth
		);
		await page.reload();
		await expect(toggle).toHaveAttribute('aria-pressed', 'false');
		await row(page).click();
		await expect(window.getByTestId('script-sheet')).toContainText('Barkeep');
		await window.getByRole('button', { name: 'Close' }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await toggle.click();
		await expect(page.getByTestId('library-pane')).toBeVisible();
	});
});

test('search is always over the list, and folds nothing away', async ({ page }) => {
	// Trevor (2026-12-23), with option A: the search no longer hides behind a button.
	await page.goto('/library');
	await (await addStormFront(page)).getByRole('button', { name: 'Close' }).tap();
	// Where nothing fits beside the list, items always open in a window: no Preview.
	await expect(page.getByRole('button', { name: 'Preview', exact: true })).toHaveCount(0);
	const listTop = () => table(page).evaluate((t) => t.getBoundingClientRect().top + scrollY);
	const before = await listTop();
	await search(page, 'nothing like it');
	await expect(table(page)).toContainText('No matches');
	expect(await listTop()).toBe(before);
	// Esc clears it, as every search field does.
	await page.getByRole('searchbox', { name: 'Search the Library' }).press('Escape');
	await expect(row(page)).toBeVisible();
});

test('a script shows the same details as in Search, and plays from there', async ({ page }) => {
	// Trevor (2026-10-17): "exact same info and style as in the search".
	await page.goto('/library');
	const script = await addStormFront(page);
	const details = script.getByTestId('script-details');
	for (const fact of ['Author', 'Type', 'Source', 'Version', 'Folder', 'Tags']) {
		await expect(details.getByRole('term').filter({ hasText: fact }).first()).toBeVisible();
	}
	await expect(script.getByTestId('script-checks')).toBeVisible();
	await expect(script.getByTestId('script-sheet')).toContainText('Barkeep');
	await expect(await itemAction(script, 'Print')).toBeEnabled();
	await expect(await itemAction(script, 'Share')).toBeEnabled();
	await page.keyboard.press('Escape');
	await script.getByRole('button', { name: 'Play', exact: true }).tap();
	await expect(page).toHaveURL(/\/new-game$/);
});

test('a long script scrolls to its end in the Library', async ({ page }) => {
	// Trevor (2026-10-18): "While viewing script in library, cannot scroll."
	await page.goto('/library');
	const long = [
		{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
		...['barkeep', 'bookkeeper', 'privateeye', 'cardcounter', 'pianoplayer', 'cardreader'],
		...[
			'coroner',
			'deputy',
			'telegraphoperator',
			'newlywed',
			'gunfighter',
			'sheriff',
			'saloonowner'
		],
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
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(long))
	});
	const script = pane(page, 'Storm Front');
	await expect(script.getByTestId('script-sheet')).toContainText('Outlaw');
	const scroller = script.getByTestId('library-pane');
	expect(
		await scroller.evaluate((el) => el.scrollHeight > el.clientHeight),
		'the script is longer than the dialog'
	).toBe(true);
	// Part way down, a pinned type heading stops right under the pinned script header, with
	// no row showing between them (Trevor, 2026-11-06: Temperance Speaker sat above Citizens).
	const townsfolk = script.getByRole('button', { name: /Citizens/ }).first();
	const typeTop = await townsfolk.evaluate((el) => el.getBoundingClientRect().top);
	await scroller.evaluate((el, by) => el.scrollBy(0, by), typeTop);
	await expect
		.poll(async () => {
			const head = await script.getByTestId('library-item-actions').boundingBox();
			const band = await townsfolk.boundingBox();
			return head && band ? Math.abs(band.y - (head.y + head.height)) : Infinity;
		})
		.toBeLessThan(24);
	await scroller.hover();
	await page.mouse.wheel(0, 20000);
	await expect
		.poll(() => scroller.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 2))
		.toBe(true);
	await expect(
		script.getByTestId('script-sheet').getByText('Outlaw', { exact: true }).last()
	).toBeInViewport();
	await noSidewaysScroll(page);
});

test('a script made in the Script builder opens there from the Library', async ({ page }) => {
	await page.goto('/script-builder');
	await page.getByRole('textbox', { name: 'Name' }).fill('Built here');
	for (const name of ['Barkeep', 'Outlaw']) {
		await page.getByTestId('character-picker').getByRole('button', { name, exact: true }).tap();
	}
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
	await (await pageAction(page, 'Clear the script')).tap();
	await page
		.getByRole('alertdialog', { name: 'Clear the script?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();

	await page.goto('/library');
	await row(page, 'Built here').tap();
	await pane(page, 'Built here').getByRole('button', { name: 'Edit', exact: true }).tap();
	await expect(page).toHaveURL(/\/script-builder$/);
	await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Built here');
	await expect(page.getByTestId('count-demon')).toHaveText('1');
});

test('a saved BotC Scripts script still offers its other versions', async ({ page }) => {
	// Trevor (2026-10-17): a script saved at one version can still open all the others.
	const content = (version: string) => [
		{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
		...homebrew.slice(1),
		...(version === '1.1.0' ? ['saloonowner'] : [])
	];
	await botcHas(page, {
		number: 1900,
		name: 'Storm Front',
		found: '1.0.0',
		versions: { '1.1.0': content('1.1.0'), '1.0.0': content('1.0.0') }
	});

	// Saved from Search at 1.0.0.
	await page.goto('/workshop/search#kind=script');
	await page
		.getByRole('table', { name: 'Scripts' })
		.getByRole('button', { name: /^Storm Front/ })
		.tap();
	const search = page.getByRole('complementary', { name: 'Script details' });
	await expect(search.getByTestId('script-sheet')).toContainText('Barkeep');
	await search.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(search.getByRole('button', { name: 'Save', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	await page.goto('/library');
	await row(page).tap();
	const script = pane(page, 'Storm Front');
	const save = script.getByRole('button', { name: 'Save', exact: true });
	const play = script.getByRole('button', { name: 'Play', exact: true });
	// The one main button is Play, or Save for a version not in the Library yet.
	await expect(save).toHaveCount(0);
	await expect(play).toBeEnabled();
	await expect(script.getByTestId('newer-version').getByRole('button')).toHaveText('Newer: 1.1.0');
	await script.getByRole('combobox', { name: 'Version' }).tap();
	await page.getByRole('option', { name: /^1\.1\.0/ }).tap();
	await expect(script.getByTestId('script-sheet')).toContainText('Saloon Owner');
	// Only a preview until saved: the Library still holds 1.0.0, so nothing here deletes it.
	await expect(save).toBeVisible();
	await expect(play).toHaveCount(0);
	await itemAction(script, 'Print');
	await expect(page.getByRole('menuitem', { name: 'Delete', exact: true })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await script.getByRole('button', { name: 'Close' }).tap();
	await expect(row(page)).toHaveCount(1);

	// Saving another version keeps both.
	await row(page).tap();
	await script.getByRole('combobox', { name: 'Version' }).tap();
	await page.getByRole('option', { name: /^1\.1\.0/ }).tap();
	await save.tap();
	await expect(play).toBeVisible();
	await expect(save).toHaveCount(0);
	await script.getByRole('button', { name: 'Close' }).tap();
	await expect(row(page)).toHaveCount(2);
});

test('a script edited in the Script builder is marked as a variation, with what changed', async ({
	page
}) => {
	// Trevor (2026-10-17): an edited script says it is a variation, and shows what the variation is.
	await page.goto('/library');
	await (await addStormFront(page)).getByRole('button', { name: 'Edit', exact: true }).tap();
	await expect(page).toHaveURL(/\/script-builder$/);
	await page.getByRole('textbox', { name: 'Name' }).fill('Storm Front (no Folk Hero)');
	await page
		.getByTestId('character-picker')
		.getByRole('button', { name: 'Folk Hero', exact: true })
		.tap();
	await page
		.getByTestId('character-picker')
		.getByRole('button', { name: 'Saloon Owner', exact: true })
		.tap();
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();

	await page.goto('/library');
	// The original stays in the Library beside the variation.
	await expect(row(page)).toHaveCount(2);
	await row(page, /^Storm Front \(no Folk Hero\)/).tap();
	const script = pane(page, 'Storm Front (no Folk Hero)');
	await expect(script.getByTestId('variation-of')).toContainText('Storm Front');
	await script.getByRole('button', { name: 'What changed' }).tap();
	const changes = page.getByTestId('variation-changes');
	await expect(changes).toContainText('Storm Front (no Folk Hero)');
	await expect(changes.getByRole('definition').nth(4)).toContainText('Saloon Owner');
	await expect(changes.getByRole('definition').nth(5)).toContainText('Folk Hero');
	await noSidewaysScroll(page);
});

test('a file of homebrew characters is guessed as a collection or a character, with the reason', async ({
	page
}) => {
	// Trevor, 2026-10-22 (backlog L23): "show guess with a dropdown, show reason for choice".
	const character = (id: string, name: string) => ({
		id,
		name,
		team: 'townsfolk',
		ability: 'Each night, learn a number.'
	});
	const upload = (name: string, json: unknown) =>
		page.getByLabel('Script file').setInputFiles({
			name,
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(json))
		});
	await page.goto('/library');
	const dialog = page.getByRole('dialog', { name: 'Add to the Library' });
	const kind = dialog.getByRole('combobox', { name: 'Add as' });

	await upload('bakers.json', [character('baker', 'Baker'), character('miller', 'Miller')]);
	await expect(kind).toHaveText('Character Collection');
	await expect(dialog.getByTestId('kind-reason')).toHaveText(
		'No script details and only homebrew characters.'
	);
	await noSidewaysScroll(page);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(pane(page, 'bakers')).toBeVisible();
	await page.keyboard.press('Escape');

	await upload('cook.json', character('cook', 'Cook'));
	await expect(kind).toHaveText('Character');
	await expect(dialog.getByTestId('kind-reason')).toHaveText('A single character, not a list.');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(pane(page, 'Cook')).toBeVisible();
	await page.keyboard.press('Escape');

	// A wrong guess is one choice to fix: the same file added as a script.
	await upload('pair.json', [character('tailor', 'Tailor'), character('weaver', 'Weaver')]);
	await kind.tap();
	await page.getByRole('option', { name: 'Script' }).tap();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	// As a script it goes through the Script check like any other.
	await expect(page.getByRole('dialog', { name: 'Script check' })).toBeVisible();
});

test('game mode and special rule files are Library items, added and opened like scripts', async ({
	page
}) => {
	// Trevor (2026-11-01): mode files go in the Library beside scripts and characters.
	await page.goto('/library');
	const addFile = (name: string, json: unknown) =>
		page.getByLabel('Script file').setInputFiles({
			name,
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(json))
		});
	await addFile('tiny-mode.json', {
		format: 2,
		id: 'tiny-mode',
		name: 'Tiny Mode',
		games: [{ id: 'wildheart-last-orders', version: GAME_VERSION }],
		sources: [{ title: 'Our group', url: 'https://example.com/tiny' }],
		// Setting the counts makes it a game mode (one format, labelled by its parts).
		setup: { counts: { kind: 'table' }, restricted: { banned: ['taxidermist'] } }
	});
	const mode = pane(page, 'Tiny Mode');
	await expect(mode.getByTestId('library-mode')).toBeVisible();
	await mode.getByRole('button', { name: 'Close' }).tap();

	await addFile('quiet-rule.json', {
		kind: 'special-rule',
		format: 2,
		id: 'quiet-rule',
		name: 'Quiet Rule',
		games: [{ id: 'wildheart-last-orders', version: GAME_VERSION }],
		sources: [],
		setup: { text: ['No talking at night.'] }
	});
	const rule = pane(page, 'Quiet Rule');
	await expect(rule.getByTestId('library-mode')).toBeVisible();
	await rule.getByRole('button', { name: 'Close' }).tap();

	// Each kind has its own place in the sidebar's Kinds drop-down.
	await showKind(page, 'Game modes');
	await expect(table(page).locator('tbody tr')).toHaveCount(1);
	await expect(row(page, 'Tiny Mode')).toBeVisible();
	await showKind(page, 'Special rules');
	await expect(row(page, 'Quiet Rule')).toBeVisible();

	// A file with problems adds nothing: it opens in the Import box with every problem listed.
	await addFile('broken.json', { format: 2, id: 'Bad Id', setup: {} });
	const box = page.getByRole('dialog', { name: 'Import', exact: true });
	await expect(box.getByLabel('Link or JSON')).toHaveValue(/"Bad Id"/);
	await expect(box.getByRole('status')).toContainText('id: must be lower-case');
	await expect(box.getByRole('status')).toContainText('sources: must be a list of links');
	await box.getByRole('button', { name: 'Cancel' }).tap();
	await expect(box).toBeHidden();

	// Edit opens it in the Game designer.
	await showKind(page, 'Everything');
	await row(page, 'Tiny Mode').tap();
	await mode.getByRole('button', { name: 'Edit', exact: true }).tap();
	await expect(page).toHaveURL(/\/game-designer/);
	await expect(page.getByRole('textbox', { name: /^Name/ })).toHaveValue('Tiny Mode');

	// Play opens New game with it chosen (Trevor, 2026-12-23: every item has one main button).
	await page.goto('/library');
	await (await rowAction(page, 'Tiny Mode', 'Play')).tap();
	await expect(page).toHaveURL(/\/new-game/);
	await expect(page.getByTestId('modes-and-rules')).toContainText('Tiny Mode');

	// Deleted from the Library, it is gone from New game too.
	await page.goto('/library');
	await row(page, 'Tiny Mode').tap();
	await (await itemAction(mode, 'Delete')).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete Tiny Mode from this device?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(row(page, 'Tiny Mode')).toHaveCount(0);
	await expect(row(page, 'Quiet Rule')).toBeVisible();
});

test('Play on a game in the Library starts a game of it', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/library');
	await (await rowAction(page, 'Werewolf', 'Play')).tap();
	await expect(page.getByTestId('new-game-game')).toHaveText('Werewolf');
	await expect(page.getByTestId('script-choice')).toHaveText('Classic Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
});
