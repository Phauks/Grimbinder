import { openImport } from './library-actions.ts';
import { expect, test } from '@playwright/test';

// The File guide (Trevor, 2026-12-22: every kind people may upload to the Workshop "has proper
// documentation, kind of like an API info page"; he picked its own page): a page per kind, each
// with its fields, limits, an example and a download.

test('the File guide opens a page for each kind, with its fields and an example', async ({
	page
}) => {
	await page.goto('/workshop/file-guide');
	const main = page.getByRole('main');
	await expect(main.getByRole('heading', { level: 1 })).toHaveText('File Guide');
	await expect(main.getByRole('listitem')).toHaveCount(19);
	await main.getByRole('link', { name: 'Sound packs' }).tap();

	await expect(page).toHaveURL(/\/workshop\/file-guide\/sound-pack$/);
	await expect(main.getByRole('heading', { level: 1 })).toHaveText('Sound packs');
	await expect(main).toContainText('JSON (.json)');
	await expect(main).toContainText('8 MB');
	await expect(main).toContainText('MP3, Ogg');
	await expect(main.locator('[data-guide-field="audio"]')).toContainText('Required');
	await expect(main.locator('[data-guide-field="moment"]')).not.toContainText('Required');
	await expect(main.getByText('"harbour"')).toBeVisible();

	await main.getByRole('button', { name: 'Download the guide' }).tap();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Markdown (.md)' }).tap()
	]);
	expect(download.suggestedFilename()).toBe('sound-pack-file-guide.md');

	await main.getByRole('link', { name: 'File guide' }).tap();
	await expect(page).toHaveURL(/\/workshop\/file-guide$/);
});

test('a kind with many parts opens as a list of them', async ({ page }) => {
	await page.goto('/workshop/file-guide/game');
	const main = page.getByRole('main');
	await expect(main.locator('[data-guide-field="modesAndRules"]')).toBeVisible();
	const phases = main.locator('[data-guide-field="phases"]').first();
	await expect(phases).toBeHidden();
	await main.getByRole('button', { name: /^game\.rounds/ }).tap();
	await expect(phases).toBeVisible();
	// What a field means, and one inside it, which the built app downloads apart from their
	// specs (`guide-texts.ts`).
	await expect(phases).toContainText('Each round’s phases, in order.');
});

test('Import in the Library links to the File guide', async ({ page }) => {
	await page.goto('/library');
	await openImport(page);
	await page
		.getByRole('dialog', { name: 'Import' })
		.getByRole('link', { name: 'File guide' })
		.tap();
	await expect(page).toHaveURL(/\/workshop\/file-guide$/);
	await expect(page.getByRole('dialog', { name: 'Import' })).toBeHidden();
});
