import { expect, test, type Page } from '@playwright/test';
import { signedIn } from './friends.ts';
import { ENDPOINT, fakePush } from './push.ts';
import { openSettingsDialog } from './shell.ts';

// Settings > Notifications (Trevor, 2026-12-28: "Unify notifications to single area", picked B):
// every notification on one screen, what has several behind a gear and a count. Its switches and
// the ones where their features are do the same thing. A push needs the app's service worker,
// which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });

const serviceWorkerReady = (page: Page) =>
	page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});

const section = (page: Page) => page.getByTestId('notifications');
const tick = (page: Page, name: string) =>
	section(page).getByRole('checkbox', { name: `${name}, App`, exact: true });

test('signed out, this device’s own are on offer and the rest ask for an account', async ({
	page
}) => {
	test.slow();
	await fakePush(page);
	await page.goto('/settings/notifications');
	await expect(section(page)).toContainText('Sign in for the rest');
	await expect(tick(page, 'Game invites')).toBeDisabled();
	await expect(tick(page, 'Ruling questions')).toBeDisabled();
	await expect(section(page).getByRole('button', { name: 'Choose chats' })).toBeDisabled();

	await serviceWorkerReady(page);
	await tick(page, 'Back to town').tap();
	await expect(tick(page, 'Back to town')).toBeChecked();

	// The switch in Sound is the same one.
	await page.keyboard.press('Escape');
	const settings = await openSettingsDialog(page);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	await expect(
		settings.getByRole('checkbox', { name: 'Alert while locked or closed' })
	).toBeChecked();
});

test('signed in, invites turn on for the account, and groups are behind a gear', async ({
	browser
}) => {
	test.slow();
	const { page } = await signedIn(browser, 'noted', { serviceWorkers: 'allow' });
	await fakePush(page);
	const made = await page.request.post('/api/friends/groups/create', {
		headers: { Origin: new URL(page.url()).origin },
		data: { name: 'Board Game Cafe' }
	});
	expect(made.ok()).toBe(true);
	await page.goto('/settings/notifications');
	await serviceWorkerReady(page);
	await expect(section(page)).not.toContainText('Sign in for the rest');

	await expect(tick(page, 'Game invites')).toBeEnabled();
	await tick(page, 'Game invites').tap();
	await expect
		.poll(() =>
			page.evaluate(async (endpoint) => {
				const response = await fetch('/api/friends/push', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ endpoint, kind: 'invites' })
				});
				return ((await response.json()) as { on: boolean }).on;
			}, ENDPOINT)
		)
		.toBe(true);
	await expect(tick(page, 'Game invites')).toBeChecked();

	const count = page.getByTestId('notify-groups-count');
	await expect(count).toHaveText('0 of 1');
	await section(page).getByRole('button', { name: 'Choose groups' }).tap();
	const groups = page.getByRole('dialog', { name: 'New games in groups' });
	await groups.getByRole('checkbox', { name: 'Board Game Cafe, App' }).tap();
	await expect(groups.getByRole('checkbox', { name: 'Board Game Cafe, App' })).toBeChecked();
	await groups.getByRole('button', { name: 'Close' }).tap();
	await expect(count).toHaveText('1 of 1');

	// Turning public games on for the first time opens their window, its switch already on.
	await tick(page, 'Public games').tap();
	const alerts = page.getByRole('dialog', { name: 'Game alerts' });
	await expect(alerts.getByRole('checkbox', { name: 'Tell me when a game opens' })).toBeChecked();
});
