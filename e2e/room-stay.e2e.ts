import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { joinCall, toRoomCall, withCallService } from './call-service.ts';
import { joins, openRoom } from './room-people.ts';
import { goTo } from './shell.ts';
import { closesForEveryone } from './table-rooms.ts';

// Trevor, 2027-01-02: "pressing room in the left sidebar feels weird, since it opens a whole
// different screen than the other buttons do", picked "A: Keep the sidebar beside the Room".
test.use({
	channel: 'chromium',
	permissions: ['microphone', 'camera'],
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

const bar = (page: Page) => page.getByTestId('room-bar');
const status = (page: Page) => page.getByTestId('room-status');

test('someone in the Room opens other pages and stays in it, with its call', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const said = await withCallService(page);
	const code = await openRoom(page, 'Ann');
	// Alone, with no call, there is nothing to keep.
	await goTo(page, 'Help', 'FAQ');
	await expect(page).toHaveURL(/\/faq$/);
	await expect(bar(page)).toHaveCount(0);
	await goTo(page, 'Play', 'Room');
	await expect(page.getByTestId('room-code').first()).toContainText(code.slice(3));

	await toRoomCall(page);
	await page.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
	await joinCall(page);
	await expect.poll(() => said).toContain('room voice-join');
	const before = said.length;
	const bob = await joins(browser, testInfo, code, 'Bob', withCallService);
	await joinCall(bob);
	await expect(status(page)).toHaveText('2 people');
	await expect(status(bob)).toHaveText('2 people');

	// Both look something up: the bar says how many are there, and nobody has left.
	for (const device of [page, bob]) {
		await goTo(device, 'Help', 'FAQ');
		await expect(device).toHaveURL(/\/faq$/);
		await expect(bar(device)).toContainText('2 people');
		await expect(bar(device).getByTestId('call-mic')).toBeVisible();
	}
	await page.waitForTimeout(1500); // Past the moment a screen's connection is kept for the next.
	await expect(bar(page)).toContainText('2 people');
	// Ann's call is the one it was: it never left, nor joined again.
	const since = said.slice(before);
	expect(since.filter((message) => /voice-(leave|join)$/.test(message))).toEqual([]);

	// Its name leads back, and so does the menu's Room: to Ann's room, not a new one of Bob's.
	await bar(page).getByRole('link', { name: /^Room/ }).tap();
	await expect(status(page)).toHaveText('2 people');
	await expect(bar(page)).toHaveCount(0);
	await goTo(bob, 'Play', 'Room');
	await expect(bob).toHaveURL(new RegExp(`/room#${code}$`));
	await expect(status(bob)).toHaveText('2 people');

	// Leaving from the bar steps out.
	await goTo(bob, 'Help', 'FAQ');
	await bar(bob).getByRole('button', { name: 'Leave room' }).tap();
	await expect(bar(bob)).toHaveCount(0);
	await expect(status(page)).toHaveText('1 person');

	// A room that closes says so on the page they are on.
	const cat = await joins(browser, testInfo, code, 'Cat', withCallService);
	await joinCall(cat);
	await goTo(cat, 'Help', 'FAQ');
	await expect(bar(cat)).toContainText('2 people');
	await closesForEveryone(page, []);
	await expect(cat.getByText('The Storyteller closed this room.').first()).toBeVisible();
	await expect(bar(cat)).toHaveCount(0);
	await expect(cat).toHaveURL(/\/faq$/);
});

test('someone reading another page hears that the game started', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	await goTo(bob, 'Help', 'FAQ');
	await expect(bar(bob)).toContainText('2 people');
	await page.getByTestId('room-open-table').tap();
	await expect(page).toHaveURL(/\/open-table/);
	await expect(bar(bob)).toContainText('A game is being played');
	await bob.getByRole('button', { name: 'Go to the room' }).tap();
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));
	await expect(bar(bob)).toHaveCount(0);
});

test('on a laptop the sidebar stays beside the Room', async ({ page }, testInfo) => {
	test.skip(testInfo.project.name !== 'tablet', 'its own screen sizes');
	await page.setViewportSize({ width: 1440, height: 900 });
	await openRoom(page, 'Ann');
	const sidebar = page.getByRole('navigation', { name: 'Menu', exact: true });
	for (const width of [1440, 1024]) {
		await page.setViewportSize({ width, height: 768 });
		await expect(sidebar).toBeVisible();
		await expect(sidebar.getByRole('link', { name: 'Room', exact: true })).toHaveAttribute(
			'aria-current',
			'page'
		);
		// The book is still beside the table, and nothing is wider than the screen.
		await expect(page.getByTestId('beside-pane')).toBeVisible();
		await expect
			.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
			.toBeLessThanOrEqual(0);
	}
	// Back from another page, the menu shows the Room's section again.
	await sidebar.getByRole('tab', { name: 'Help' }).tap();
	await sidebar.getByRole('link', { name: 'FAQ', exact: true }).tap();
	await expect(page).toHaveURL(/\/faq$/);
	await page.goBack();
	await expect(sidebar.getByRole('link', { name: 'Room', exact: true })).toBeVisible();
	// Closed, the table has the whole screen and a hamburger of its own.
	await page.setViewportSize({ width: 1440, height: 768 });
	await sidebar.getByRole('button', { name: 'Menu', exact: true }).tap();
	await expect(sidebar).toHaveCount(0);
	await expect(page.getByTestId('game-logo')).toBeVisible();
	await page.getByRole('button', { name: 'Menu', exact: true }).tap();
	await expect(sidebar).toBeVisible();
});
