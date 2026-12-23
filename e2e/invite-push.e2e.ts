import { expect, test, type Page } from '@playwright/test';
import { befriend, closeFriendSettings, friendSettings, liveRoom, signedIn } from './friends.ts';
import { ENDPOINT, fakePush } from './push.ts';
import { openSettingsDialog } from './shell.ts';

// These tests need the app's service worker, which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });

// Push invites (plan F8; Trevor: friends features must not be spammy, so invites only, and off
// until turned on): "Notify me of game invites" on Friends keeps this device's push address on
// the account, and a friend's invite is pushed to it. The local server sends no push to a push
// service, so the test asks the account whether this device is on and when an invite was last
// pushed to it.

const LABEL = 'Notify me of game invites';

/**
 * Waits for the service worker, which a push subscription needs (device-push's claim awaits
 * `serviceWorker.ready`). A fresh browser installs it by precaching the whole build, which can
 * outlast a poll's 5 seconds while other tests run.
 */
async function serviceWorkerReady(page: Page) {
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
}

/** What the account says about this device's invite notifications. */
async function pushState(
	page: Page,
	kind = 'invites'
): Promise<{ on: boolean; pushedAt?: number }> {
	return page.evaluate(
		async ([endpoint, kind]) => {
			const response = await fetch('/api/friends/push', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ endpoint, kind })
			});
			return response.json();
		},
		[ENDPOINT, kind]
	);
}

test('invite notifications start off, and turning them on keeps this device on the account', async ({
	browser
}) => {
	test.slow();
	const bob = await signedIn(browser, 'bob', { serviceWorkers: 'allow' });
	await fakePush(bob.page);
	await bob.page.goto('/friends');
	await friendSettings(bob.page);
	const toggle = bob.page.getByRole('checkbox', { name: LABEL });
	await expect(toggle).not.toBeChecked();
	await expect(toggle).toBeEnabled();
	expect(await pushState(bob.page)).toEqual({ on: false });

	await serviceWorkerReady(bob.page);
	await bob.page.getByText(LABEL, { exact: true }).tap();
	await expect(toggle).toBeChecked();
	await expect.poll(() => pushState(bob.page)).toEqual({ on: true });
	await closeFriendSettings(bob.page);

	// The device's one subscription is shared, but Back to town alerts stay off (plan U12).
	await openSettingsDialog(bob.page);
	const settings = bob.page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	await expect(
		settings.getByRole('checkbox', { name: 'Alert while locked or closed' })
	).not.toBeChecked();
	await bob.page.keyboard.press('Escape');

	// Opened again, the switch shows what the account keeps.
	await bob.page.reload();
	await friendSettings(bob.page);
	await expect(toggle).toBeChecked();

	await bob.page.getByText(LABEL, { exact: true }).tap();
	await expect(toggle).not.toBeChecked();
	await expect.poll(() => pushState(bob.page)).toEqual({ on: false });
});

test("a friend's invite is pushed to a device with invite notifications on", async ({
	browser
}) => {
	test.slow();
	const ann = await signedIn(browser, 'ann', { serviceWorkers: 'allow' });
	const bob = await signedIn(browser, 'bob', { serviceWorkers: 'allow' });
	await fakePush(bob.page);
	await befriend(ann, bob);
	await bob.page.goto('/friends');
	await friendSettings(bob.page);
	await serviceWorkerReady(bob.page);
	await bob.page.getByText(LABEL, { exact: true }).tap();
	await expect(bob.page.getByRole('checkbox', { name: LABEL })).toBeChecked();
	await expect.poll(() => pushState(bob.page)).toEqual({ on: true });

	await liveRoom(ann.page);
	await ann.page.getByRole('button', { name: 'Invite friends' }).tap();
	const sheet = ann.page.getByRole('dialog', { name: 'Invite friends' });
	const row = sheet.getByTestId('invite-friends').getByRole('listitem').filter({
		hasText: bob.username
	});
	await row.getByRole('button', { name: 'Invite' }).tap();
	await expect(row.getByRole('button', { name: 'Invited' })).toBeDisabled();
	await expect.poll(async () => (await pushState(bob.page)).pushedAt).toBeGreaterThan(0);
});

test('invite notifications are off and disabled where the browser has no push', async ({
	browser
}) => {
	const bob = await signedIn(browser, 'bob', { serviceWorkers: 'allow' });
	await bob.page.addInitScript(() => {
		delete (window as { PushManager?: unknown }).PushManager;
	});
	await bob.page.goto('/friends');
	await friendSettings(bob.page);
	const toggle = bob.page.getByRole('checkbox', { name: LABEL });
	await expect(toggle).toBeDisabled();
	await expect(toggle).not.toBeChecked();
});

test("a chat's new messages reach this device once that is on, and the notification opens the chat", async ({
	browser
}) => {
	test.slow();
	const [ann, bob] = await Promise.all([
		signedIn(browser, 'ann'),
		signedIn(browser, 'bob', { serviceWorkers: 'allow' })
	]);
	await befriend(ann, bob);
	await fakePush(bob.page);
	const lines = (page: Page) => page.getByTestId('chat-lines');
	const write = async (text: string) => {
		await ann.page.getByRole('textbox', { name: `Message ${bob.username}` }).fill(text);
		await ann.page.getByRole('button', { name: 'Send', exact: true }).tap();
		await expect(lines(ann.page)).toContainText(text);
	};
	await ann.page.goto(`/u/${bob.username}`);
	await ann.page.getByRole('button', { name: `Message ${bob.username}` }).tap();
	await write('Good game last night!');
	const listed = await bob.page.request.get('/api/messages');
	const { chats } = (await listed.json()) as { chats: { id: string }[] };

	// Where a notification's tap opens the app: at its chat.
	const path = `/messages#${chats[0].id}`;
	await bob.page.goto('/friends');
	await bob.page.goto(path);
	await expect(lines(bob.page)).toContainText('Good game last night!');
	await expect(bob.page).toHaveURL(/\/messages$/);

	await bob.page.getByRole('button', { name: 'Chat details' }).tap();
	const notify = bob.page.getByRole('checkbox', { name: 'Notify me of new messages' });
	await expect(notify).not.toBeChecked();
	await serviceWorkerReady(bob.page);
	const saved = bob.page.waitForResponse('**/api/messages/notify');
	await bob.page.getByText('Notify me of new messages').tap();
	expect((await saved).ok()).toBe(true);
	await expect(notify).toBeChecked();
	expect(await pushState(bob.page, 'messages')).toEqual({ on: true });
	expect(await pushState(bob.page)).toEqual({ on: false });

	// With the app open it hears the line itself, and nothing is pushed.
	await write('Same time Friday?');
	await expect(lines(bob.page)).toContainText('Same time Friday?');
	expect(await pushState(bob.page, 'messages')).toEqual({ on: true });

	// With it closed, the next one is pushed.
	await bob.page.goto('about:blank');
	await write('Bring the big table');
	await expect
		.poll(async () => {
			const answer = await bob.page.request.post('/api/friends/push', {
				headers: { Origin: new URL(ann.page.url()).origin },
				data: { endpoint: ENDPOINT, kind: 'messages' }
			});
			return typeof ((await answer.json()) as { pushedAt?: number }).pushedAt;
		})
		.toBe('number');

	// Its tap on a Messages page that is already open goes to the chat too.
	await bob.page.goto('/messages');
	const row = bob.page.getByTestId('messages').getByRole('button', { name: ann.username });
	await expect(row.first()).toBeVisible();
	await bob.page.goto(path);
	await expect(lines(bob.page)).toContainText('Bring the big table');

	// Signing out lets the device go, also where no screen with such a switch was opened.
	const subscribed = () => bob.page.evaluate(() => !!localStorage.getItem('e2e-fake-push'));
	await bob.page.goto('/account');
	expect(await subscribed()).toBe(true);
	await bob.page
		.getByTestId('devices-table')
		.getByRole('button', { name: /^Sign out .*\(this device\)$/ })
		.tap();
	await expect.poll(subscribed).toBe(false);
});
