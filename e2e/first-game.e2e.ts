import { expect, test } from '@playwright/test';
import { openStep } from './bag-steps.ts';
import { join } from './demo-room.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openTab } from './tabs.ts';

// Trevor (2026-12-26): Last Orders is the main game. It comes with the app, so nobody adds it
// from the Workshop first, and a player who joins isn't asked to trust or download anything.
test('New game opens on Last Orders, which a player joins with nothing to add', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await page.goto('/new');
	await expect(page.getByTestId('new-game-game')).toHaveText('Last Orders');
	await expect(page.getByTestId('script-choice')).toHaveText('First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	const share = page.getByTestId('share-code');
	await expect(share).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.textContent())!.replace(/\s/g, '');

	const phone = await join(browser, testInfo.project.use, code, 'Ana');
	await expect(phone.getByRole('dialog', { name: 'This game uses' })).toHaveCount(0);
	await openTab(phone, 'Script');
	await expect(phone.locator('[data-character="barkeep"]').first()).toBeVisible();
	await phone.goto('/library');
	await expect(phone.getByTestId('library-table')).toContainText('No items');
});

test('a script that names no game plays Clocktower, whatever New game opened on', async ({
	page
}) => {
	await page.goto('/new');
	await page.getByTestId('script-side').getByText('Custom', { exact: true }).tap();
	await page
		.getByTestId('script-import')
		.fill(
			JSON.stringify([{ id: '_meta', name: 'Dry Gulch' }, 'chef', 'empath', 'poisoner', 'imp'])
		);
	await page.getByTestId('script-import').press('Enter');
	await expect(page.getByTestId('new-game-game')).toHaveText('Blood on the Clocktower');
	await expect(page.getByTestId('script-choice')).toHaveText('Dry Gulch');
});

test('the setup checks name its characters, not their ids', async ({ page }) => {
	await page.goto('/new');
	await expect(page.getByTestId('script-list')).toBeVisible();
	await chooseScript(page, 'Bad Blood');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await openStep(page, 'Characters');
	await page.locator('.main[data-character-id="pretender"]').tap();
	await openStep(page, 'Players');
	await expect(page.getByTestId('stand-in-pretender')).toContainText('Pretender');
});
