import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { joinCall, withCallService } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';

/**
 * Blur my background (Trevor, 2026-12-26). Chromium's fake camera shows a flat test card with no
 * person in it, so all of it comes out blurred; the service worker is off so the test can see,
 * and stop, what the blur downloads.
 */
test.use({
	channel: 'chromium',
	serviceWorkers: 'block',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/** A game's board, in its call with the camera on, with the voice and video set-up open. */
async function openCamera(page: Page) {
	await page.addInitScript(() => {
		const devices = navigator.mediaDevices;
		const open = devices.getUserMedia.bind(devices);
		const cameras: MediaStreamTrack[] = [];
		devices.getUserMedia = async (wanted) => {
			const stream = await open(wanted);
			cameras.push(...stream.getVideoTracks());
			return stream;
		};
		Object.assign(window, { cameras });
	});
	await withCallService(page);
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await page.goto(board);
	let session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
	await joinCall(page);
	session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Video', { exact: true }).tap();
	await session.getByRole('button', { name: /^Microphone and camera/ }).tap();
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	await setup.getByRole('button', { name: /camera on/i }).tap();
	await expect(setup.getByRole('button', { name: /camera off/i })).toBeVisible();
	return setup;
}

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

const openedCameras = (page: Page) =>
	page.evaluate(() =>
		(window as unknown as { cameras: MediaStreamTrack[] }).cameras.map((c) => c.readyState)
	);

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
	await expect.poll(() => edges(page)).toBeLessThan(20);
	await expect.poll(() => fetched.some((url) => /\.tflite$/.test(url))).toBe(true);
	await expect(setup.getByTestId('call-problem')).toHaveText('');

	// The camera itself goes with the blurred picture of it: its light goes out.
	await setup.getByRole('button', { name: /camera off/i }).tap();
	await expect.poll(async () => (await openedCameras(page)).every((s) => s === 'ended')).toBe(true);

	await page.reload();
	const session = await openPane(page, 'Call');
	await session.getByRole('button', { name: /^Microphone and camera/ }).tap();
	await expect(blur).toBeChecked();
});

// Headless Chromium has a graphics chip as far as a page can tell, so the tests above draw on
// it; here there is none, and the picture is drawn on 2D canvases instead.
test('the blur is drawn without a graphics chip too', async ({ page, context }) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	await page.addInitScript(() => {
		const get = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (
			this: HTMLCanvasElement,
			...wanted: Parameters<typeof get>
		) {
			const needsChip = (wanted[1] as WebGLContextAttributes)?.failIfMajorPerformanceCaveat;
			return needsChip ? null : get.apply(this, wanted);
		} as typeof get;
	});
	const setup = await openCamera(page);
	await expect.poll(() => edges(page)).toBeGreaterThan(100);
	await setup.getByText('Blur my background', { exact: true }).tap();
	await expect.poll(() => edges(page)).toBeLessThan(20);
	await expect(setup.getByTestId('call-problem')).toHaveText('');
});

test('a blur that can’t load blurs the whole picture and says so', async ({ page, context }) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	await context.route('**/blur/*.tflite', (route) => route.abort());
	const setup = await openCamera(page);
	await setup.getByText('Blur my background', { exact: true }).tap();
	await expect(setup.getByTestId('call-problem')).toHaveText(
		'Couldn’t blur just your background, so your whole picture is blurred.'
	);
	await expect.poll(() => edges(page)).toBeLessThan(20);
});
