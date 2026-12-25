import { expect, test, type Page } from '@playwright/test';
import { liveRoom, signedIn } from './friends.ts';
import { openSettingsDialog, theMenu } from './shell.ts';

// Streamer mode (plan M175, Trevor 2026-12-23: "Both, the streamer chooses", with Streamer mode
// in each): what would let a stream's viewers into a room, or find its streamer, is covered on
// this device, and can still be copied.

const DOTS = '••• •••';

async function setStreamerMode(page: Page, on: boolean) {
	await openSettingsDialog(page);
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Streaming' })
		.tap();
	const toggle = settings.getByRole('checkbox', { name: 'Streamer mode' });
	await expect(toggle).toBeChecked({ checked: !on });
	await settings.getByText('Streamer mode', { exact: true }).tap();
	await expect(toggle).toBeChecked({ checked: on });
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
}

/** Turns it on before the page opens, for what is tested on a screen Settings isn't over. */
const startStreaming = (page: Page) =>
	page.addInitScript(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ streamerMode: true }))
	);

test('Streamer mode covers the join code, its link and its QR code', async ({ page, context }) => {
	test.slow();
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const { board, code } = await liveRoom(page);
	const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;

	await page.goto(board);
	const corner = page.getByTestId('board-room-code');
	await expect(corner).toContainText(spaced);
	await setStreamerMode(page, true);
	await expect(corner).toContainText(DOTS);
	await expect(corner).not.toContainText(spaced);

	await page.goto(`${board}/room`);
	const shown = page.getByTestId('share-code');
	await expect(page.getByTestId('share-code-hidden')).toHaveText(DOTS);
	await expect(shown).toBeHidden();
	await expect(page.getByTestId('share-hidden')).toBeVisible();
	await expect(page.getByTestId('share-url')).toHaveValue('Hidden');
	await expect(page.getByRole('img', { name: /QR/ })).toBeHidden();

	// Copy sends the real one, and the eye shows it here for a moment.
	await page.getByRole('button', { name: 'Copy code' }).tap();
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(code);
	await page.getByRole('button', { name: 'Hide code' }).tap();
	await expect(shown).toBeVisible();
	await expect(shown).toHaveText(spaced);

	// Join game covers what is typed.
	await page.goto('/join');
	await page.locator('#room-code').fill(code);
	await expect(page.locator('.code-field .box').first()).toHaveText('•');
	await expect(page.locator('#room-code')).toHaveValue(code);

	await page.goto(board);
	await setStreamerMode(page, false);
	await expect(corner).toContainText(spaced);
});

test('the Room has no QR code in Streamer mode, and Share is beside the code', async ({ page }) => {
	await startStreaming(page);
	await page.addInitScript(() =>
		localStorage.setItem('grim-games-room-name', JSON.stringify('Ann'))
	);
	await page.goto('/room');
	await expect(page.getByTestId('room-status')).toHaveText('1 person');
	await expect(page.getByTestId('room-code-hidden').first()).toHaveText(DOTS);
	await expect(page.getByTestId('room-qr')).toHaveCount(0);
	await page.getByRole('button', { name: 'Share', exact: true }).first().tap();
	await expect(page.getByTestId('share-hidden')).toBeVisible();
	await expect(page.getByTestId('share-url')).toHaveValue('Hidden');
});

test('Streamer mode hides the account’s email address @data-check', async ({ browser }) => {
	test.slow();
	const { page } = await signedIn(browser, 'streamer');
	const email = (await page.getByTestId('account-email').textContent())!.trim();
	expect(email).toContain('@');
	await startStreaming(page);
	await page.reload();
	await expect(page.getByTestId('account-email')).toHaveText('Hidden');
	await expect(page.locator('body')).not.toContainText(email);
	await page.goto('/profile');
	await expect(page.getByTestId('profile-account')).toContainText('Hidden');
	await expect(page.locator('body')).not.toContainText(email);
	await (await theMenu(page)).getByTestId('nav-account').tap();
	const accounts = page.getByRole('dialog', { name: 'Accounts', exact: true });
	await expect(accounts.getByText('Hidden', { exact: true })).toBeVisible();
	await expect(page.locator('body')).not.toContainText(email);
});

test.describe('notifications', () => {
	// These need the app's service worker, which the config blocks for every other test.
	test.use({ serviceWorkers: 'allow', permissions: ['notifications'] });

	test('say nothing of who wrote or what it is about @data-check', async ({ page, context }) => {
		test.slow();
		await page.goto('/');
		await page.evaluate(async () => void (await navigator.serviceWorker.ready));
		const worker = context.serviceWorkers()[0];
		// A browser in a test draws no notifications, so the worker keeps what it would show.
		await worker.evaluate(() => {
			const shown: string[] = [];
			Object.assign(self, { shown });
			const { registration } = self as unknown as { registration: ServiceWorkerRegistration };
			registration.showNotification = async (title, options) =>
				void shown.push(`${title}: ${options?.body}`);
		});
		const push = (message: object) =>
			worker.evaluate((data) => {
				const Push = (self as unknown as { PushEvent: new (type: string, init: object) => Event })
					.PushEvent;
				self.dispatchEvent(new Push('push', { data }));
			}, JSON.stringify(message));
		const chatted = { type: 'account-message', from: 'Bob', name: 'Friday game' };
		const notes = () => worker.evaluate(() => (self as unknown as { shown: string[] }).shown);

		await push({ ...chatted, chat: 'one' });
		await expect.poll(notes).toEqual(['Friday game: Bob sent a message']);

		await setStreamerMode(page, true);
		await push({ ...chatted, chat: 'two' });
		await expect.poll(async () => (await notes()).length).toBe(2);
		const said = (await notes()).find((note) => !note.startsWith('Friday game'));
		expect(said).toMatch(/: You have a new notification\. Open the app to see it\.$/);
		expect(said).not.toContain('Bob');

		await push({ type: 'ruling', from: 'Bob', title: 'Friday script' });
		await expect.poll(notes).toEqual(['Friday game: Bob sent a message', said, said]);

		// A scheduled game's reminder is another kind of notification, and names the game.
		await push({
			type: 'scheduled-notice',
			notice: 'soon',
			id: 'abcdefghij',
			name: 'Saturday game',
			at: Date.now()
		});
		await expect.poll(async () => (await notes()).length).toBe(4);
		expect((await notes()).at(-1)).toBe(said);
	});
});
