import { expect, test } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';

// The shared character picker: type groups close from their header like a caret menu.

test('the seat character picker has collapsible type groups; search shows every match', async ({
	page
}) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });

	const townsfolk = picker.getByRole('button', { name: 'Citizens', exact: true });
	const washerwoman = picker.getByRole('button', { name: 'Barkeep', exact: true });
	await expect(townsfolk).toHaveAttribute('aria-expanded', 'true');
	await townsfolk.tap();
	await expect(townsfolk).toHaveAttribute('aria-expanded', 'false');
	await expect(washerwoman).toBeHidden();
	await expect(picker.getByRole('button', { name: 'Outlaw', exact: true })).toBeVisible();

	// A search shows matches in closed groups too, then the group closes again.
	const search = picker.getByRole('searchbox', { name: 'Search characters' });
	await search.fill('barkee');
	await expect(washerwoman).toBeVisible();
	await expect(townsfolk).toHaveAttribute('aria-expanded', 'true');
	await search.fill('');
	await expect(washerwoman).toBeHidden();

	// Remembered on this device.
	await page.keyboard.press('Escape');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await expect(townsfolk).toHaveAttribute('aria-expanded', 'false');
});
