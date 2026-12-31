import { libraryItem } from './library-actions.ts';
import { openTab } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openSettingsDialog } from './shell.ts';
import { adult, liveRoom, signedIn } from './friends.ts';
import { sessionSection } from './players.ts';
import { letIn } from './waiting.ts';

// Trevor (2026-12-17): "allow loading art packs separate from games, so that players can use
// different art for characters. Allow this to be loaded from a storytellers device." He picked
// that the Storyteller's pack is offered to phones as a choice, never put on them.

/** A one-pixel PNG: the art itself doesn't matter, only which picture shows. */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
	'base64'
);
const picture = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

/** Settings > Icons, where Character art is chosen. */
async function openIcons(page: Page) {
	const dialog = await openSettingsDialog(page);
	await dialog
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Icons' })
		.tap();
	return dialog;
}

/** Character art's drop-down, opened, with its options showing. */
async function openArtChoice(page: Page) {
	const select = page.getByRole('combobox', { name: 'Character art' });
	const add = page.getByRole('option', { name: 'Add art pack' });
	await expect(async () => {
		if (!(await add.isVisible())) await select.tap();
		await expect(add).toBeVisible({ timeout: 1000 });
	}).toPass();
	return select;
}

/** Makes a pack from pictures named after characters, in Settings > Icons. */
async function addPack(page: Page, name: string) {
	await openIcons(page);
	await openArtChoice(page);
	await page.getByRole('option', { name: 'Add art pack' }).tap();
	const add = page.getByRole('dialog', { name: 'Add art pack' });
	await add
		.getByTestId('art-pack-files')
		.setInputFiles([picture('outlaw.png'), picture('Card Reader_g.png'), picture('holiday.png')]);
	await expect(add.getByText('2 characters')).toBeVisible();
	await expect(add.getByText("Couldn't match: holiday.png")).toBeVisible();
	await add.getByRole('textbox', { name: 'Name' }).fill(name);
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toBeHidden();
	await expect(page.getByRole('combobox', { name: 'Character art' })).toHaveText(name);
}

const outlawIcon = (page: Page) =>
	page
		.locator('[data-character="outlaw"]')
		.getByRole('button', { name: 'Outlaw', exact: true })
		.locator('img');

test('a pack made from pictures shows its art, and is kept in the Library', async ({ page }) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'art.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([{ id: '_meta', name: 'Art Test' }, 'cardcounter', 'outlaw'])
		)
	});
	await expect(libraryItem(page, 'Art Test')).toBeVisible();
	await page.goto('/play');
	await expect(outlawIcon(page)).toHaveAttribute('src', /^data:image\/png/);
	const own = (await outlawIcon(page).getAttribute('src'))!;

	await addPack(page, 'Inked');
	await page.keyboard.press('Escape');
	await expect(outlawIcon(page)).toHaveAttribute('src', /^data:image\//);
	await expect(outlawIcon(page)).not.toHaveAttribute('src', own);
	// Characters it has no picture for keep the app's own icon.
	await expect(
		page
			.locator('[data-character="cardcounter"]')
			.getByRole('button', { name: 'About the Card Counter' })
			.locator('img')
	).toHaveAttribute('src', /^data:image\/png/);

	// The Library lists it as an art pack, with its pictures.
	await page.goto('/library');
	const row = page.getByTestId('library-table').getByRole('button', { name: /^Inked/ });
	await expect(row).toHaveAttribute('data-kind', 'art');
	await expect(row).toContainText('2 characters');
	await row.tap();
	const pane = page
		.getByRole('dialog', { name: 'Inked' })
		.or(page.getByRole('region', { name: 'Inked' }));
	await expect(pane.getByRole('list', { name: 'Pictures' }).getByRole('img')).toHaveCount(2);

	// Back to the app's own icons.
	await page.goto('/play');
	await openIcons(page);
	await openArtChoice(page);
	await page.getByRole('option', { name: 'App icons' }).tap();
	await page.keyboard.press('Escape');
	await expect(outlawIcon(page)).toHaveAttribute('src', own);
});

test('Import takes an art pack over 1 MB @data-check', async ({ page }) => {
	await page.goto('/library');
	const pack = {
		kind: 'art-pack',
		format: 1,
		id: 'inked',
		name: 'Inked',
		pictures: { outlaw: `data:image/png;base64,${PNG.toString('base64')}` }
	};
	await page.getByLabel('Script file').setInputFiles({
		name: 'inked.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(pack).padEnd(1_500_000))
	});
	// It opens in the Library, over the list on a phone.
	const added = page.getByRole('dialog', { name: 'Inked' });
	await expect(added.getByRole('list', { name: 'Pictures' }).getByRole('img')).toHaveCount(1);
});

test("the Storyteller's art is offered to phones, which choose it", async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/');
	await addPack(page, 'Table Art');
	await page.keyboard.press('Escape');
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	// A pack made on the Storyteller's device isn't on the Workshop: nothing loads until the
	// player trusts it (Trevor, 2026-12-18).
	const ask = phone.getByRole('dialog', { name: 'This game uses' });
	await expect(ask.getByTestId('room-own-files')).toContainText('Table Art');
	await ask.getByText('I trust these files from the Storyteller').tap();
	await ask.getByRole('button', { name: 'Add for this Session' }).tap();
	await expect(ask).toBeHidden();
	await openTab(phone, 'Script');
	await expect(outlawIcon(phone)).toHaveAttribute('src', /^data:image\/png/);
	const own = (await outlawIcon(phone).getAttribute('src'))!;
	// Offered, not put on the phone: its own art stays until it chooses.
	await openIcons(phone);
	const select = await openArtChoice(phone);
	await phone.getByRole('option', { name: "Storyteller's: Table Art" }).tap();
	await expect(select).toHaveText("Storyteller's: Table Art");
	await phone.keyboard.press('Escape');
	await expect(outlawIcon(phone)).toHaveAttribute('src', /^data:image\//);
	await expect(outlawIcon(phone)).not.toHaveAttribute('src', own);
});

// Trevor (2026-12-18): files a Storyteller uses that aren't on the Workshop need "special
// consent", a way to "inspect the files before they take it", a mark in the lobby, players may
// "keep them as well", and "verify the checksum".
test("a game with the Storyteller's own pack is marked, inspected and trusted before it loads", async ({
	browser
}) => {
	test.slow();
	const host = await signedIn(browser, 'inker');
	await adult(host.page);
	await host.page.goto('/');
	await addPack(host.page, 'Inked Own');
	await host.page.keyboard.press('Escape');
	const { board, code } = await liveRoom(host.page);
	await host.page.goto(board);
	const session = await sessionSection(host.page, 'Online room');
	await session.getByRole('button', { name: 'Public listing' }).tap();
	const listing = host.page.getByRole('dialog', { name: 'Public listing' });
	await listing.getByText('Listed in Public games', { exact: true }).tap();
	const name = `Inked ${code}`;
	await listing.getByLabel('Name').fill(name);
	await listing.getByRole('button', { name: 'Save' }).tap();
	await expect(listing).toBeHidden();

	// Marked in the lobby, and listed under Needs as not on the Workshop.
	const visitor = await signedIn(browser, 'looker');
	await adult(visitor.page);
	const page = visitor.page;
	await page.goto('/join-game#public');
	const row = page.getByTestId('public-games').getByRole('row').filter({ hasText: name });
	await expect(row.getByTestId('own-files-mark')).toHaveText('Own files');
	await page.goto(`/public-games/${code}`);
	await expect(page.getByTestId('own-files-mark')).toBeVisible();
	const own = page.getByTestId('room-own-files');
	await expect(own).toContainText('Inked Own');
	await expect(own).toContainText('Not on the Workshop');

	// Inspected before joining: the file, and its checksum checked.
	await own.getByRole('button', { name: 'Inspect Inked Own' }).tap();
	const inspect = page.getByRole('dialog', { name: 'Inked Own' });
	await expect(inspect.getByTestId('own-file-check')).toHaveText(
		'Unchanged since the Storyteller offered it'
	);
	await expect(inspect.getByTestId('own-file-text')).toContainText('"name": "Inked Own"');
	await page.keyboard.press('Escape');
	await expect(inspect).toBeHidden();

	// Joining asks; both buttons wait for "I trust these files".
	await page.getByTestId('public-game-join').tap();
	const ask = page.getByRole('dialog', { name: 'This game uses' });
	await expect(ask.getByRole('button', { name: 'Add to Library' })).toBeDisabled();
	await expect(ask.getByRole('button', { name: 'Add for this Session' })).toBeDisabled();
	await expect(ask.getByRole('button', { name: 'Report this room' })).toBeVisible();
	await ask.getByText('I trust these files from the Storyteller').tap();
	await ask.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByText('Added to your Library')).toBeVisible();
	await letIn(host.page, page, 'Looker');
	await expect(page).toHaveURL(new RegExp(`/join/${code}`));

	// Kept on this device, and offered by the room too.
	await openIcons(page);
	await openArtChoice(page);
	await expect(page.getByRole('option', { name: 'Inked Own', exact: true })).toBeVisible();
	await expect(page.getByRole('option', { name: "Storyteller's: Inked Own" })).toBeVisible();
});
