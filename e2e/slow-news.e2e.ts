import { expect, test, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { closePane } from './players.ts';
import { ENDPOINT, fakePush } from './push.ts';
import { makeSlow } from './slow-game.ts';
import { openTab } from './tabs.ts';

// These tests need the app's service worker, which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });

// News of a slow game (plan M198) reaches a device with the app closed: it gives the game's room
// its push address. A test browser has no push service, so the browser's subscription is faked;
// who is told of what is in worker/room-slow-news.test.ts and core/sync/slow-news.test.ts.

/** What the device told the room about the news and being on screen, in order. */
function sentToRoom(page: Page): unknown[] {
	const sent: unknown[] = [];
	page.on('websocket', (socket) =>
		socket.on('framesent', ({ payload }) => {
			const message = JSON.parse(String(payload));
			if (message.slow || message.type === 'showing') sent.push(message);
		})
	);
	return sent;
}

const LABEL = 'Notify me about this game';

test(
	'a player and the Storyteller turn on notifications for a slow game',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.slow();
		await fakePush(page);
		const code = await demoRoom(page);
		const board = new URL(page.url()).pathname;
		await makeSlow(page, board);
		const told = sentToRoom(page);
		await page.goto(board);
		await expect.poll(() => told).toContainEqual({ type: 'showing', on: true });

		const phone = await join(
			browser,
			{ ...testInfo.project.use, serviceWorkers: 'allow' },
			code,
			'Cat',
			{ slow: true }
		);
		await fakePush(phone);
		const sent = sentToRoom(phone);
		await phone.reload();
		await openTab(phone, 'Votes');
		const mine = phone.getByRole('checkbox', { name: LABEL });
		await expect(mine).not.toBeChecked();
		await phone.getByText(LABEL, { exact: true }).tap();
		// The switch waits for the service worker, which stores the whole app first.
		await expect(mine).toBeChecked({ timeout: 30_000 });
		const address = { type: 'push', slow: true, address: { endpoint: ENDPOINT } };
		await expect.poll(() => sent.at(-1)).toMatchObject(address);
		// The room hears it again whenever the device comes back.
		sent.length = 0;
		await phone.reload();
		await expect.poll(() => sent).toContainEqual(expect.objectContaining({ type: 'push' }));

		await closePane(page);
		await page
			.locator('.toolbar-timer')
			.getByRole('button', { name: 'Time left, 48 h. Change it' })
			.tap();
		await page.getByText(LABEL, { exact: true }).tap();
		await expect.poll(() => told.at(-1)).toMatchObject(address);
		await page.getByText(LABEL, { exact: true }).tap();
		await expect.poll(() => told.at(-1)).toEqual({ type: 'push', slow: true });
		await phone.context().close();
	}
);
