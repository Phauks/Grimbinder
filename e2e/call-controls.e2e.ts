import { expect, test } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { withCallService } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openTab } from './tabs.ts';

// Where your own microphone and camera are (Trevor, 2026-12-22: "A: Middle of the bottom bar"):
// in a phone's bottom bar on every tab, and in the top bar where the pane is beside the board, as
// on the tablet. Your own face is on your own seat, so the middle covers nobody's.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

test('your microphone and camera are on every tab, and your face on your own seat', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const onPhone = testInfo.project.name === 'phone';
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	await expect(page.getByTestId('call-controls')).toHaveCount(0);
	const session = await openPane(page, 'Session');
	for (const name of ['Voice', 'Video']) {
		await session.getByText(name, { exact: true }).tap();
		await expect(session.getByRole('checkbox', { name, exact: true })).toBeChecked();
	}
	// The Storyteller's, in the same places.
	const theirs = onPhone ? page.getByTestId('pane-bar') : page.getByRole('toolbar');
	await expect(theirs.getByTestId('call-mic')).toBeVisible();
	await closePane(page);
	await expect(theirs.getByTestId('call-camera')).toBeVisible();

	const context = await browser.newContext({
		...testInfo.project.use,
		permissions: ['microphone', 'camera']
	});
	const phone = await context.newPage();
	await withCallService(phone);
	await phone.goto(`/join/${code}`);
	const setup = phone.getByRole('dialog', { name: 'Voice and video' });
	await setup.getByRole('button', { name: 'Join the call' }).tap();
	await expect(setup).toHaveCount(0);
	await openProfile(phone);
	await setPlayerName(phone, 'Ann');
	await phone.keyboard.press('Escape');

	// On every tab, big enough to tap, and over no tab.
	const mic = phone.getByTestId('call-mic');
	const camera = phone.getByTestId('call-camera');
	const bar = phone.getByTestId('player-screen-bar');
	for (const tab of ['Script', 'Chat', 'Grim']) {
		await openTab(phone, tab);
		await expect(mic).toBeEnabled();
		await expect(camera).toBeEnabled();
	}
	if (onPhone) {
		await expect(bar.getByTestId('call-controls')).toBeVisible();
		const tabs = bar.locator('[data-part="trigger"][data-scope="tabs"]');
		await expect(tabs).toHaveText(['Grim', 'Game', 'Players', 'More']);
		for (const button of [mic, camera]) {
			const box = (await button.boundingBox())!;
			expect(box.width).toBeGreaterThanOrEqual(44);
			expect(box.height).toBeGreaterThanOrEqual(44);
			for (const tab of await tabs.all()) {
				const other = (await tab.boundingBox())!;
				expect(other.x + other.width <= box.x + 1 || other.x >= box.x + box.width - 1).toBe(true);
			}
		}
	} else await expect(bar).toHaveCount(0);

	await mic.tap();
	await expect(mic).toHaveAccessibleName('Turn microphone on');
	await mic.tap();
	await expect(mic).toHaveAccessibleName('Turn microphone off');

	// With no seat, your own face is in the middle; once you sit, it is on your seat.
	await camera.tap();
	await expect(camera).toHaveAccessibleName('Turn camera off');
	const own = phone.getByTestId('board-centre-call').getByTestId('call-own-face');
	await expect(own).toBeVisible();
	await phone.getByTestId('grim-seat').first().tap();
	await phone
		.getByRole('alertdialog', { name: 'Sit in Seat 1?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(
		phone.getByTestId('grim-seat').first().getByTestId('seat-camera').locator('video')
	).toBeVisible();
	await expect(own).toHaveCount(0);
	if (process.env.SHOTS) {
		await phone.screenshot({ path: `${process.env.SHOTS}/${testInfo.project.name}-me.png` });
		await page.screenshot({ path: `${process.env.SHOTS}/${testInfo.project.name}-st.png` });
	}
	await context.close();
});
