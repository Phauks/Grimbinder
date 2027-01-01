import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { expectWayBack, goTo } from './shell.ts';

// Extensions, the other services the app works with (plan M227; Trevor, 2026-12-31, picked "B, a
// list with settings beside it"): side by side on a tablet, one at a time on a phone.

test('each extension opens beside the list, or in its place on a phone', async ({
	page
}, testInfo) => {
	const phone = testInfo.project.name === 'phone';
	await page.goto('/');
	await goTo(page, 'Social', 'Extensions');
	await expect(page).toHaveURL(/\/extensions$/);
	await expectWayBack(page);
	const list = page.getByTestId('extensions-list');
	const pane = page.getByTestId('extension');
	const obs = list.getByRole('link', { name: 'OBS Studio' });
	await expect(obs).toBeVisible();
	// Beside the list, the first is open already.
	if (phone) await expect(pane).toHaveCount(0);
	else await expect(obs).toHaveAttribute('aria-current', 'page');

	await list.getByRole('link', { name: 'Tabletop Simulator' }).tap();
	await expect(page).toHaveURL(/\/extensions\/tabletop-simulator$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tabletop Simulator');
	await expectWayBack(page);
	if (phone) await expect(list).toHaveCount(0);
	await pane.getByRole('button', { name: 'Import a table' }).tap();
	const box = page.getByRole('dialog', { name: 'Import', exact: true });
	await expect(box).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(box).toBeHidden();

	// The path on the page's bar leads back to the list.
	await page.getByRole('main').getByRole('link', { name: 'Extensions' }).tap();
	await expect(page).toHaveURL(/\/extensions$/);
	await list.getByRole('link', { name: 'Your Own App' }).tap();
	await pane.getByRole('link', { name: 'Developers' }).tap();
	await expect(page).toHaveURL(/\/developers$/);
});

// Twitch is on Extensions for admins alone until it has been tried on a real channel
// (core/twitch/open.ts); features/twitch/twitch.svelte.test.ts plays the rest against a stand-in.
test('Twitch waits to be connected before its chat can do anything', async ({ page }, testInfo) => {
	await page.goto('/extensions/twitch');
	await expect(page.getByText('Twitch isn’t open to everyone yet.')).toBeVisible();
	await expectWayBack(page);
	await signIn(page, listedAdmin(testInfo, 35));
	await goTo(page, 'Social', 'Extensions');
	await page.getByTestId('extensions-list').getByRole('link', { name: 'Twitch' }).tap();
	await expect(page).toHaveURL(/\/extensions\/twitch$/);
	const pane = page.getByTestId('extension');
	await expect(pane.getByRole('button', { name: 'Connect Twitch' })).toBeVisible();
	await expect(pane.getByRole('img', { name: 'An example of a Twitch chat' })).toBeVisible();
	for (const name of ['Chat guesses who’s evil', 'Predict who wins', 'Answer !script'])
		await expect(pane.getByRole('checkbox', { name })).toBeDisabled();
	// It fits the screen, however narrow.
	const wider = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
	expect(await page.evaluate(wider)).toBeLessThanOrEqual(0);
});
