import { leaveBuildersOnClocktower } from './clocktower-builders.ts';
import { expect, test } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { openInfoTokens } from './toolbar.ts';
import { openPane } from './players.ts';

test.beforeEach(({ page }) => leaveBuildersOnClocktower(page));

// The info-token sheet the grimoire board opens from its header (Trevor, 2026-10-16).

test('a card to show with long character names keeps the sheet its width', async ({ page }) => {
	// A game's Demon bluffs with long names, then "not in play" added to the cards to show.
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	await openPane(page, 'Bluffs');
	await page.getByRole('button', { name: 'Choose' }).first().tap();
	const names = ['Fortune Teller', 'Washerwoman', 'Investigator'];
	for (const name of names)
		await page
			.getByRole('group', { name: 'Bluff characters' })
			.getByRole('button', { name: new RegExp(`^${name}`) })
			.tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await page.keyboard.press('Escape');
	await openInfoTokens(page);
	await page
		.getByRole('button', { name: 'Add These characters are not in play to the cards to show' })
		.tap();

	// The characters wrap as badges under the card; nothing goes off the side.
	const chain = page.getByTestId('chain-list');
	for (const name of names) await expect(chain.getByText(name, { exact: true })).toBeVisible();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	const overflow = await sheet.evaluate((el) =>
		[el, ...el.querySelectorAll('*')].some(
			(e) =>
				e.scrollWidth > e.clientWidth + 1 &&
				getComputedStyle(e).overflowX !== 'visible' &&
				!e.classList.contains('chain-text')
		)
	);
	expect(overflow).toBe(false);
	const box = await sheet.boundingBox();
	const show = await page.getByRole('button', { name: /^Show 1/ }).boundingBox();
	expect(show!.x + show!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
});

test('"not in play" on the info tokens page uses the bluff picker, with its toggle and Random', async ({
	page
}) => {
	// Trevor, 2026-10-18: the same picker as the Demon bluffs, Random included. Good
	// characters only, with no filter to change it (Trevor, 2026-10-19).
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'These characters are not in play', exact: true }).tap();
	await expect(page.getByRole('combobox', { name: 'Characters' })).toHaveCount(0);
	// On from the start (Trevor, 2026-10-20).
	await expect(page.getByRole('checkbox', { name: 'Not in play only' })).toBeChecked();
	// Good characters only: no evil type is listed.
	await expect(page.getByRole('heading', { name: 'Minions' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Demons' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Townsfolk' })).toBeVisible();
	await page.getByRole('button', { name: 'Random', exact: true }).tap();
	const chosen = page.getByRole('list', { name: 'Chosen' });
	await expect(chosen.locator('[data-character-id]')).toHaveCount(3);
});

test('opening a card that asks for characters leaves the keyboard closed', async ({ page }) => {
	// Sheets never focus a field when they open (Trevor, 2026-10-19).
	await page.goto('/info-tokens');
	await page.getByRole('button', { name: 'You are', exact: true }).tap();
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	await expect(search).toBeVisible();
	await expect(search).not.toBeFocused();
});
