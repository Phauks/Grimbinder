import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { FINDER_LOADED as LOADED, openCamera, openedCameras } from './call-camera.ts';
import { openPane } from './players.ts';

/**
 * Blur my background (Trevor, 2026-12-26). Chromium's fake camera shows a flat test card with no
 * person in it, so all of it comes out blurred; the service worker is off so the test can see,
 * and stop, what the blur downloads. A test browser draws graphics in software, so the blur
 * takes the path without a graphics chip here; blur/painter.svelte.test.ts draws both.
 */
test.use({
	channel: 'chromium',
	serviceWorkers: 'block',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/** How many sharp edges are in the picture this device's own face shows. */
function edges(page: Page): Promise<number> {
	return page.evaluate(async () => {
		const shown = [...document.querySelectorAll('video')].find(
			(v) => (v.srcObject as MediaStream | null)?.getVideoTracks().length
		);
		if (!shown) return -1;
		// Its own element: a face behind a dialog is paused.
		const video = Object.assign(document.createElement('video'), {
			muted: true,
			srcObject: shown.srcObject
		});
		await video.play();
		await new Promise((resolve) => setTimeout(resolve, 300));
		const { videoWidth: width, videoHeight: height } = video;
		const context = Object.assign(document.createElement('canvas'), { width, height }).getContext(
			'2d'
		)!;
		context.drawImage(video, 0, 0);
		const { data } = context.getImageData(0, 0, width, height);
		let sharp = 0;
		for (let i = 4; i < data.length; i += 4) if (Math.abs(data[i + 1] - data[i - 3]) > 60) sharp++;
		return sharp;
	});
}

test('Blur my background blurs what is sent, stays on, and lets the camera go', async ({
	page,
	context
}) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	const fetched: string[] = [];
	context.on('request', (request) => fetched.push(request.url()));
	const setup = await openCamera(page);
	await expect.poll(() => edges(page)).toBeGreaterThan(100);
	// Nothing of it is downloaded until it is asked for.
	expect(fetched.filter((url) => /tflite|vision_wasm/.test(url))).toEqual([]);

	const blur = setup.getByRole('checkbox', { name: 'Blur my background' });
	await setup.getByText('Blur my background', { exact: true }).tap();
	await expect(blur).toBeChecked();
	await expect.poll(() => edges(page), LOADED).toBeLessThan(20);
	await expect.poll(() => fetched.some((url) => /\.tflite$/.test(url)), LOADED).toBe(true);
	await expect(setup.getByTestId('call-problem')).toHaveText('');

	// The camera itself goes with the blurred picture of it: its light goes out.
	await setup.getByRole('button', { name: /camera off/i }).tap();
	await expect.poll(async () => (await openedCameras(page)).every((s) => s === 'ended')).toBe(true);

	await page.reload();
	const session = await openPane(page, 'Call');
	await session.getByRole('button', { name: /^Microphone and camera/ }).tap();
	await expect(blur).toBeChecked();
});

test('a blur that can’t load blurs the whole picture and says so', async ({ page, context }) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	const setup = await openCamera(page);
	// Only now: a routed context has no HTTP cache, and a busy machine loads the app slowly.
	await context.route('**/blur/*.tflite', (route) => route.abort());
	await setup.getByText('Blur my background', { exact: true }).tap();
	await expect(setup.getByTestId('call-problem')).toHaveText(
		'Couldn’t blur just your background, so your whole picture is blurred.',
		LOADED
	);
	await expect.poll(() => edges(page)).toBeLessThan(20);
});
