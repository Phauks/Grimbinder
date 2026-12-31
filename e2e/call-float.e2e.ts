import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { joinCall, withCallService } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { takeFirstSeat } from './player-name.ts';
import { openPane } from './players.ts';
import { openTab } from './tabs.ts';

// The call in a small window over other tabs (M186; Trevor, 2026-12-24, picked "A: Whoever is
// talking"), opened from the Call view. Who it shows and which cameras come while it is open are
// in call-float.svelte.test.ts, as CI has no call service to bring anyone else's face.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/** The small window's page, as the app opened it. */
const inWindow = (page: Page, testid: string) =>
	page.evaluate((id) => {
		const { window: small } = (
			window as unknown as { documentPictureInPicture: { window: Window | null } }
		).documentPictureInPicture;
		const found = small?.document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
		if (!found) return undefined;
		const { bottom, right, height } = found.getBoundingClientRect();
		return {
			label: found.getAttribute('aria-label'),
			fits: bottom <= small!.innerHeight && right <= small!.innerWidth,
			height
		};
	}, testid);

test('the call goes on in a small window, with your microphone and camera in it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const session = await openPane(page, 'Call');
	// In its place, off, until there is a call.
	await expect(session.getByTestId('call-float-open')).toBeDisabled();
	for (const name of ['Voice', 'Video']) {
		await session.getByText(name, { exact: true }).tap();
		await expect(session.getByRole('checkbox', { name, exact: true })).toBeChecked();
	}

	const context = await browser.newContext({
		...testInfo.project.use,
		permissions: ['microphone', 'camera']
	});
	const player = await context.newPage();
	await withCallService(player);
	await player.goto(`/join/${code}`);
	await openTab(player, 'Grim');
	await takeFirstSeat(player, 'Ann');
	await joinCall(player);
	await openTab(player, 'Call');
	const open = player.getByTestId('call-float-open');
	await open.tap();
	await expect(open).toHaveText('Close the small window');
	await expect.poll(() => inWindow(player, 'call-face')).toBeTruthy();

	// Its buttons are the app's own: whole, big enough to press, and the same microphone.
	const mic = await inWindow(player, 'call-mic');
	expect(mic).toMatchObject({ label: 'Turn microphone off', fits: true });
	expect(mic!.height).toBeGreaterThanOrEqual(43.5);
	expect(await inWindow(player, 'call-camera')).toMatchObject({ fits: true });
	await player.evaluate(() => {
		const { window: small } = (
			window as unknown as { documentPictureInPicture: { window: Window } }
		).documentPictureInPicture;
		small.document.querySelector<HTMLElement>('[data-testid="call-mic"]')!.click();
	});
	await expect(player.getByRole('button', { name: 'Turn microphone on' })).toBeVisible();
	await expect
		.poll(async () => (await inWindow(player, 'call-mic'))?.label)
		.toBe('Turn microphone on');

	// It stays as the player moves around the app, and goes with the button.
	await openTab(player, 'Grim');
	expect(await inWindow(player, 'call-float')).toBeTruthy();
	await openTab(player, 'Call');
	await open.tap();
	await expect(open).toHaveText('Open the small window');
	expect(await inWindow(player, 'call-float')).toBeUndefined();
	await context.close();
});
