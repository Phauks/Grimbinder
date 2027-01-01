import { expect, test } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';

// Video quality in the Call view (Trevor, 2026-12-27): what 720p and 1080p need beside what this
// device has. Chromium's fake camera gives 1080 lines; what is made of the figures is tested in
// core/sync/device-quality.test.ts.
test.use({
	channel: 'chromium',
	permissions: ['camera'],
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

test('says what this device can do for a call, once tested', async ({ page }) => {
	// Two pictures are sent for a few seconds each, longer on a busy computer.
	test.setTimeout(90_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const pane = await openPane(page, 'Call');
	const button = pane.getByTestId('video-quality');
	await expect(button).toHaveText('Video quality');
	await button.tap();

	const window = page.getByRole('dialog', { name: 'Video quality' });
	await expect(window).toContainText('Not tested yet');
	const camera = window.getByRole('row', { name: /^Camera/ });
	await expect(camera.getByRole('cell')).toHaveText(['720p', '1080p']);
	const { height } = (await window.boundingBox())!;

	await window.getByRole('button', { name: 'Test', exact: true }).tap();
	await expect(camera.getByRole('cell')).toHaveText(['Enough: 720p', 'Enough: 1080p']);
	await expect(window.getByRole('button', { name: 'Test again' })).toBeEnabled({ timeout: 60_000 });
	await expect(window.getByRole('row', { name: /^Download/ })).toContainText(/\d Mbps/);
	await expect(window.getByText(/^Up to (480|720|1080)p$/)).toBeVisible();
	// Its rows keep their places, and nothing runs off the side.
	expect((await window.boundingBox())!.height).toBeCloseTo(height, -1);
	const wide = await window.evaluate((el) => el.scrollWidth - el.clientWidth);
	expect(wide).toBeLessThanOrEqual(0);

	await window.getByRole('button', { name: 'Close' }).tap();
	await expect(button).toContainText(/Video quality: up to \d+p$/);
});
