import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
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

/** The room as a server with a call service: `page` can join, and is told it has. */
async function withCallService(page: Page): Promise<void> {
	await page.routeWebSocket(/\/api\/room/, (phone) => {
		const room = phone.connectToServer();
		room.onMessage((data) => {
			const { type } = JSON.parse(String(data)) as { type: string };
			if (type === 'voice-unavailable')
				phone.send(JSON.stringify({ type: 'voice-ice', iceServers: [] }));
			else if (type !== 'voice-error') phone.send(data);
		});
		phone.onMessage((data) => {
			const { type } = JSON.parse(String(data)) as { type: string };
			if (type === 'voice-join') phone.send(JSON.stringify({ type: 'voice-joined' }));
			else room.send(data);
		});
	});
	// The microphone the app opened, to see when it lets sound through.
	await page.addInitScript(() => {
		const devices = navigator.mediaDevices;
		const open = devices.getUserMedia.bind(devices);
		devices.getUserMedia = async (wanted) => {
			const stream = await open(wanted);
			Object.assign(window, { mic: stream.getAudioTracks()[0] });
			return stream;
		};
	});
}
const heard = (page: Page) =>
	page.evaluate(() => (window as unknown as { mic?: MediaStreamTrack }).mic?.enabled);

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
	const face = phone.getByTestId('board-centre-call');
	await expect(face.getByTestId('call-mic')).toBeEnabled();
	expect(await heard(phone)).toBe(false);

	// On a phone in the middle of the bar, on every tab; a tablet, with no bar, holds the
	// microphone on its own face.
	const bar = phone.getByTestId('talk-button');
	const onPhone = testInfo.project.name === 'phone';
	await expect(bar).toHaveCount(onPhone ? 1 : 0);
	if (onPhone) {
		await openTab(phone, 'Script');
		const box = (await bar.boundingBox())!;
		expect(box.height).toBeGreaterThanOrEqual(44);
		expect(box.width).toBeGreaterThanOrEqual(44);
		// Between two tabs, over neither.
		for (const tab of await phone
			.getByTestId('player-screen-bar')
			.locator('[data-part="trigger"]')
			.all()) {
			const other = (await tab.boundingBox())!;
			expect(other.x + other.width <= box.x + 1 || other.x >= box.x + box.width - 1).toBe(true);
		}
	}
	const button = onPhone ? bar : face.getByTestId('call-mic');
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
	await face.getByTestId('call-setup-open').tap();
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
	await face.getByTestId('call-setup-open').tap();
	await expect(volume).toHaveValue('1.5');

	// Open again: heard without holding, and the bar is as it was.
	await setup.getByText('Open microphone', { exact: true }).tap();
	await expect.poll(() => heard(phone)).toBe(true);
	await setup.getByRole('button', { name: 'Close' }).tap();
	await expect(bar).toHaveCount(0);
	await context.close();
});
