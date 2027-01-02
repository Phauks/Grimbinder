import { expect, test, type Page } from '@playwright/test';
import moon from '../src/lib/core/nomination-clock/full-moon.fixture.json' with { type: 'json' };
import { expectAccessible } from './accessible.ts';
import { itemAction, libraryAdd, libraryItem } from './library-actions.ts';
import { openTableTab } from './table-rooms.ts';
import { openBand } from './theme.ts';

// Plan M249; Trevor, 2027-01-01: "Allow users to create dice sets as well", of whose mockups he
// picked "B: Six looks plus your own dice". What a file may hold is dice-set-file.test.ts's.

const picture = {
	name: 'moon.webp',
	mimeType: 'image/webp',
	buffer: Buffer.from(moon.face.split(',')[1], 'base64')
};

/** The app's own table, with a die on it, and Theme > Dice open beside it. */
async function diceInTheme(page: Page) {
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.goto('/room');
	await page.getByTestId('room-open-table').tap();
	await page.getByTestId('open-table-add').tap();
	const sheet = page.getByRole('dialog', { name: 'Add a piece' });
	await sheet.getByTestId('open-table-shape').tap();
	await page.getByRole('option', { name: 'Die', exact: true }).tap();
	await sheet.getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(page.getByTestId('open-table-dice')).toBeVisible();
	await openTableTab(page, 'Theme');
	const theme = page.getByTestId('theme-panel');
	await openBand(theme, 'Dice');
	return theme;
}

test('a dice set is made in the Library, used, changed and deleted', async ({ page }, info) => {
	test.slow();
	await page.goto('/library');
	await (await libraryAdd(page, 'New dice set')).tap();
	const maker = page.getByRole('dialog', { name: 'New dice set' });
	const preview = maker.getByTestId('dice-preview').getByRole('img');
	await expect(preview).toBeVisible();
	const confirm = maker.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	await maker.getByRole('textbox', { name: 'Name' }).fill('Moon dice');
	/** What `change` does is seen on the dice. */
	const redrawn = async (change: () => Promise<unknown>) => {
		const before = await preview.getAttribute('src');
		await change();
		await expect.poll(() => preview.getAttribute('src')).not.toBe(before);
	};
	await redrawn(() => maker.getByTestId('dice-looks').getByText('Ivory').tap());
	await redrawn(() => maker.getByRole('radio', { name: 'Blue' }).locator('..').tap());

	// The sides are in place from the start, and take pictures once they show them.
	const first = maker.getByRole('button', { name: 'Choose a picture for side 1' });
	await expect(first).toBeDisabled();
	await maker.getByRole('combobox', { name: 'On six sides' }).tap();
	await page.getByRole('option', { name: 'Pictures' }).tap();
	await redrawn(async () => {
		const chooser = page.waitForEvent('filechooser');
		await first.tap();
		await (await chooser).setFiles(picture);
	});
	await expect(maker.getByRole('button', { name: 'Change the picture on side 1' })).toBeVisible();
	const rows = maker.getByTestId('dice-maker');
	expect(await rows.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	await expectAccessible(page);
	await page.screenshot({ path: `test-results/dice-maker-${info.project.name}.png` });
	await confirm.tap();
	await expect(maker).toBeHidden();

	const opened = libraryItem(page, 'Moon dice');
	await expect(opened.getByTestId('dice-preview').getByRole('img')).toBeVisible();
	await opened.getByRole('button', { name: 'Edit', exact: true }).tap();
	const again = page.getByRole('dialog', { name: 'Edit Moon dice' });
	await again.getByTestId('dice-looks').getByText('Metal').tap();
	await again.getByRole('button', { name: 'Confirm' }).tap();
	await expect(again).toBeHidden();
	await opened.getByRole('button', { name: 'Use these dice' }).tap();
	await expect(page.getByText('These are now your dice in every game')).toBeVisible();

	// On a table they are the ones in use, changed in the Library and not there.
	const theme = await diceInTheme(page);
	const which = theme.getByRole('combobox', { name: 'Dice set' });
	await expect(which).toHaveText(/Moon dice/);
	await expect(theme.getByTestId('dice-side-1')).toBeDisabled();
	await expect(theme.getByRole('radio', { name: 'Metal' })).toBeChecked();
	await page.screenshot({ path: `test-results/dice-theme-${info.project.name}.png` });

	await page.goto('/library');
	await page.getByTestId('library-table').getByText('Moon dice').tap();
	await (await itemAction(opened, 'Delete')).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete Moon dice?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByTestId('library-table').getByText('Moon dice')).toHaveCount(0);
});

test('dice put together in Theme are kept, and saved as a set', async ({ page }) => {
	test.slow();
	let theme = await diceInTheme(page);
	await theme.getByTestId('dice-looks').getByText('Wood').tap();
	await theme.getByRole('combobox', { name: 'On six sides' }).tap();
	await page.getByRole('option', { name: 'Pictures' }).tap();
	await theme.getByTestId('dice-side-file').setInputFiles(picture);
	const side = (on: typeof theme) =>
		on.getByRole('button', { name: 'Change the picture on side 1' });
	await expect(side(theme)).toBeVisible();

	// Kept on this device, and still this person's own once it is a set as well.
	theme = await diceInTheme(page);
	await expect(side(theme)).toBeVisible();
	await expect(theme.getByRole('radio', { name: 'Wood' })).toBeChecked();
	await theme.getByRole('button', { name: 'Save to Library' }).tap();
	const maker = page.getByRole('dialog', { name: 'New dice set' });
	await expect(side(maker)).toBeVisible();
	await maker.getByRole('textbox', { name: 'Name' }).fill('Wooden moon');
	await maker.getByRole('button', { name: 'Confirm' }).tap();
	await expect(maker).toBeHidden();
	await theme.getByRole('combobox', { name: 'Dice set' }).tap();
	await page.getByRole('option', { name: 'Wooden moon' }).tap();
	await expect(side(theme)).toBeDisabled();
	await theme.getByRole('combobox', { name: 'Dice set' }).tap();
	await page.getByRole('option', { name: 'Your own' }).tap();
	await expect(side(theme)).toBeEnabled();
});
