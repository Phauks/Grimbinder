import { leaveBuildersOnClocktower } from './clocktower-builders.ts';
import { expect, test, type Page } from '@playwright/test';
import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';

test.beforeEach(({ page }) => leaveBuildersOnClocktower(page));

// Trevor (2026-12-22): creators choose fonts for what they make (he picked a style that fills
// each part, then any part changed), and a player's own font always wins.

const rootFont = (page: Page, role: string) =>
	page.evaluate(
		(r) => getComputedStyle(document.documentElement).getPropertyValue(`--font-${r}`),
		role
	);

const FONTED = [
	{
		id: '_meta',
		name: 'Haunted House',
		fonts: { heading: 'creepster', character: 'creepster', ability: 'lexend' }
	},
	'chef',
	'imp'
];

test('a script gets a style in the Script builder, and any part can change', async ({ page }) => {
	await page.goto('/build-script');
	await page.getByRole('textbox', { name: 'Name' }).fill('Haunted House');
	const picker = page.getByTestId('character-picker');
	for (const name of ['Chef', 'Imp']) await picker.getByRole('button', { name, exact: true }).tap();
	const row = page.getByTestId('builder-fonts');
	await expect(row).toHaveText("Reader's own font");
	await row.tap();

	const dialog = page.getByRole('dialog', { name: 'Fonts', exact: true });
	const pick = async (label: string, option: RegExp) => {
		const control = dialog.getByRole('combobox', { name: label });
		expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		await control.tap();
		await page.getByRole('option', { name: option }).tap();
		await expect(page.getByRole('listbox')).toBeHidden();
	};
	await pick('Style', /^Horror$/);
	const title = dialog.getByTestId('fonts-preview').getByText('Haunted House');
	await expect(title).toHaveCSS('font-family', /Creepster/);
	await expect(dialog.getByRole('combobox', { name: 'Rules text' })).toContainText('Atkinson');
	await pick('Rules text', /^Lexend/);
	await expect(dialog.getByRole('combobox', { name: 'Style' })).toContainText('Your own mix');
	// A title-only font is not offered for rules text.
	await dialog.getByRole('combobox', { name: 'Rules text' }).tap();
	await expect(page.getByRole('option', { name: /^Creepster/ })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(row).toHaveText('Creepster, Lexend');

	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	await page.reload();
	await expect(row).toHaveText('Creepster, Lexend');
	await row.tap();
	await dialog.getByRole('button', { name: 'Reset fonts' }).tap();
	await expect(dialog.getByRole('combobox', { name: 'Style' })).toContainText('Standard');
});

test("a player sees a script in its creator's fonts, and their own font wins", async ({ page }) => {
	await page.goto(`/play#s=${await encodeSharedScript(FONTED)}`);
	await expect(page.getByRole('heading', { name: 'Haunted House', level: 1 })).toHaveCSS(
		'font-family',
		/Creepster/
	);
	expect(await rootFont(page, 'ability')).toContain('Lexend');
	// The app's own words keep the reader's font.
	expect(await rootFont(page, 'body')).toContain('Atkinson');

	await page.getByTestId('you-button').tap();
	const theme = page.getByRole('dialog', { name: 'Theme', exact: true });
	await theme.getByRole('button', { name: 'Text', exact: true }).tap();
	const creators = theme.getByRole('checkbox', {
		name: 'Creators’ fonts',
		includeHidden: true
	});
	await expect(creators).toBeChecked();
	await theme.getByText('Creators’ fonts', { exact: true }).tap();
	await expect.poll(() => rootFont(page, 'heading')).toContain('Atkinson');
	await theme.getByText('Creators’ fonts', { exact: true }).tap();
	await expect.poll(() => rootFont(page, 'heading')).toContain('Creepster');

	await theme.getByRole('combobox', { name: 'Font', exact: true }).tap();
	await page.getByRole('option', { name: /^Atkinson Hyperlegible Next/ }).tap();
	for (const role of ['heading', 'character', 'ability'])
		await expect.poll(() => rootFont(page, role)).toContain('Atkinson');

	// Away from the script, nothing of its fonts stays.
	await page.evaluate(() => localStorage.removeItem('grim-games:preferences:v1'));
	await page.goto('/library');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	expect(await rootFont(page, 'heading')).toContain('Atkinson');
});
