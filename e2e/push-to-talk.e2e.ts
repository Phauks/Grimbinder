import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { withCallService } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { openPane } from './players.ts';
import { openTab } from './tabs.ts';

// Push to talk and each person's volume (Trevor, 2026-12-22; his picks "In the bottom bar" and
// "One list for everyone"). CI has no Realtime SFU, so the phone's room connection answers its
// joining as the call service would, and it is in the call with a fake microphone. Which key,
// and what a mute or a rejoin does, are in features/voice/push-to-talk.svelte.test.ts.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

const heard = (page: Page) =>
	page.evaluate(() => (window as unknown as { mic?: MediaStreamTrack }).mic?.enabled);

async function openSetup(page: Page): Promise<void> {
	await page.getByTestId('call-views').tap();
	await page.getByRole('button', { name: 'Microphone and camera' }).tap();
}

test('Talk is held to be heard, and each person has a volume on this device', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const session = await openPane(page, 'Session');
	await session.getByText('Voice', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();

	const context = await browser.newContext({
		...testInfo.project.use,
		permissions: ['microphone', 'camera']
	});
	const phone = await context.newPage();
	await withCallService(phone);
	await phone.goto(`/join/${code}`);

	// A spectator only listens, with nothing to set up, until they take a seat.
	const setup = phone.getByRole('dialog', { name: 'Voice and video' });
	await openProfile(phone);
	await setPlayerName(phone, 'Ann');
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	await phone.getByTestId('grim-seat').first().tap();
	await phone
		.getByRole('alertdialog', { name: 'Sit in Seat 1?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();

	// Picked in the set-up before the first call, so the phone joins silent.
	await expect(setup).toBeVisible();
	await setup.getByText('Push to talk', { exact: true }).tap();
	await setup.getByRole('button', { name: 'Join the call' }).tap();
	await expect(setup).toHaveCount(0);
	await openTab(phone, 'Grim');
	// The microphone itself is held: in a phone's bottom bar, in a tablet's top bar.
	const button = phone.getByTestId('call-mic');
	await expect(button).toBeEnabled();
	await expect(button).toHaveAccessibleName('Hold to talk');
	expect(await heard(phone)).toBe(false);
	if (testInfo.project.name === 'phone') await openTab(phone, 'Script');
	await expect(button).toHaveAttribute('aria-pressed', 'false');
	await button.hover();
	await phone.mouse.down();
	await expect(button).toHaveAttribute('aria-pressed', 'true');
	expect(await heard(phone)).toBe(true);
	await phone.mouse.up();
	await expect(button).toHaveAttribute('aria-pressed', 'false');
	expect(await heard(phone)).toBe(false);

	// Everyone else's volume, in the same set-up, kept on this device.
	await openTab(phone, 'Grim');
	await openSetup(phone);
	const row = setup.getByTestId('volume-row').filter({ hasText: 'Storyteller' });
	const volume = row.getByRole('slider', { name: "Storyteller's volume" });
	await expect(volume).toHaveValue('1');
	await row.getByRole('button', { name: 'Mute Storyteller for me' }).tap();
	await expect(volume).toHaveValue('0');
	await volume.fill('1.5');
	await expect(row).toContainText('150%');
	expect(await setup.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
	await phone.reload();
	await openTab(phone, 'Grim');
	await openSetup(phone);
	await expect(volume).toHaveValue('1.5');

	// Open again: heard without holding.
	await setup.getByText('Open microphone', { exact: true }).tap();
	await expect.poll(() => heard(phone)).toBe(true);
	await setup.getByRole('button', { name: 'Close' }).tap();
	await expect(setup).toHaveCount(0);
	await expect(button).toHaveAccessibleName('Turn microphone off');
	await context.close();
});
