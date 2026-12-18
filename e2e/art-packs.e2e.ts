import { openTab } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openSettingsDialog } from './shell.ts';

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
		.setInputFiles([picture('imp.png'), picture('Fortune Teller_g.png'), picture('holiday.png')]);
	await expect(add.getByText('2 characters')).toBeVisible();
	await expect(add.getByText('Not matched: holiday.png')).toBeVisible();
	await add.getByRole('textbox', { name: 'Name' }).fill(name);
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toBeHidden();
	await expect(page.getByRole('combobox', { name: 'Character art' })).toHaveText(name);
}

const impIcon = (page: Page) =>
	page
		.locator('[data-character="imp"]')
		.getByRole('button', { name: 'Imp', exact: true })
		.locator('img');

test('a pack made from pictures shows its art, and is kept in the Library', async ({ page }) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'art.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify([{ id: '_meta', name: 'Art Test' }, 'chef', 'imp']))
	});
	await expect(page.getByTestId('script-details-name')).toHaveText('Art Test');
	await page.goto('/play');
	await expect(impIcon(page)).toHaveAttribute('src', /\/data\/icons\/.*imp/);

	await addPack(page, 'Inked');
	await page.keyboard.press('Escape');
	await expect(impIcon(page)).toHaveAttribute('src', /^data:image\//);
	// Characters it has no picture for keep the app's own icon.
	await expect(
		page
			.locator('[data-character="chef"]')
			.getByRole('button', { name: 'About the Chef' })
			.locator('img')
	).toHaveAttribute('src', /\/data\/icons\/.*chef/);

	// The Library lists it as an art pack, with its pictures.
	await page.goto('/library');
	const row = page.getByTestId('library-table').getByRole('button', { name: /^Inked/ });
	await expect(row).toHaveAttribute('data-kind', 'art');
	await expect(row).toContainText('2 characters');
	await row.tap();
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
	await expect(impIcon(page)).toHaveAttribute('src', /\/data\/icons\/.*imp/);
});

test("the Storyteller's art is offered to phones, which choose it", async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/');
	await addPack(page, 'Table Art');
	await page.keyboard.press('Escape');
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Script');
	await expect(impIcon(phone)).toHaveAttribute('src', /\/data\/icons\/.*imp/);
	// Offered, not put on the phone: its own art stays until it chooses.
	await openIcons(phone);
	const select = await openArtChoice(phone);
	await phone.getByRole('option', { name: "Storyteller's: Table Art" }).tap();
	await expect(select).toHaveText("Storyteller's: Table Art");
	await phone.keyboard.press('Escape');
	await expect(impIcon(phone)).toHaveAttribute('src', /^data:image\//);
});
