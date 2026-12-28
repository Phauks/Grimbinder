import { expect, test } from '@playwright/test';
import { sayAdult, signedIn } from './friends.ts';
import { fakePush } from './push.ts';

// Game alerts (M173, Trevor, 2026-12-23): on Join game's Public tab, which public games to hear
// about. Which game reaches whom is worker/game-alerts.test.ts; this is the window. A push needs
// the app's service worker, which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });

test('game alerts ask for an account, then keep the games, days and times picked', async ({
	browser
}, testInfo) => {
	test.slow();
	const stranger = await (await browser.newContext(testInfo.project.use)).newPage();
	await stranger.goto('/join-game#public');
	await stranger.getByRole('button', { name: 'Game alerts' }).tap();
	await expect(stranger).toHaveURL(/\/sign-in#\/join-game/);
	await expect(stranger.getByText('Sign in to hear when a game opens.')).toBeVisible();

	const { page } = await signedIn(browser, 'alerted', { serviceWorkers: 'allow' });
	await fakePush(page);
	await page.goto('/join-game#public');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	const open = page.getByRole('button', { name: 'Game alerts' });
	await open.tap();
	const dialog = page.getByRole('dialog', { name: 'Game alerts' });
	const tell = dialog.getByRole('checkbox', { name: 'Tell me when a game opens' });
	await expect(tell).toBeEnabled();
	await expect(tell).not.toBeChecked();
	const days = dialog.getByRole('combobox', { name: 'Days' });
	await expect(days).toBeDisabled();
	await dialog.getByText('Tell me when a game opens', { exact: true }).tap();
	await expect(days).toHaveText('Any day');
	await days.tap();
	await page.getByRole('option', { name: 'Friday' }).tap();
	await page.getByRole('option', { name: 'Saturday' }).tap();
	await page.keyboard.press('Escape');
	const from = dialog.getByRole('combobox', { name: 'From' });
	await from.tap();
	await page.getByRole('option', { name: /^7:30\sPM$/ }).tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await sayAdult(page);
	await expect(dialog).toBeHidden();

	// Kept on the account, for this device.
	await page.reload();
	await open.tap();
	await expect(tell).toBeChecked();
	await expect(days).toHaveText(/Friday.*Saturday/);
	await expect(from).toHaveText(/7:30\sPM/);

	// Off is off for the account.
	await dialog.getByText('Tell me when a game opens', { exact: true }).tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(dialog).toBeHidden();
	await open.tap();
	await expect(tell).toBeEnabled();
	await expect(tell).not.toBeChecked();
	await expect(days).toHaveText('Any day');
});
