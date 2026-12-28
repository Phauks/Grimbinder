import { expect, test, type Locator, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { joinCall, withCallService, type CallJoin } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';

/**
 * Making calls reliable on phones (online play): the call's microphone and camera drop-downs,
 * Mirror my camera, Check microphone, and what a blocked microphone says, on the phone (an
 * iPhone's Safari) and the tablet (Android Chrome). Chromium's fake devices stand in for a real
 * microphone: a beeping "Fake Default Audio Input" and two more. No Realtime app runs in tests,
 * so the page's room connection answers for one (call-service.ts); rejoining, headsets and a
 * mirrored camera are tested against Cloudflare (/mnt/project-files/online-play/cf-reconnect.js)
 * and in core/sync/call-*.test.ts. What a phone offers to send is read from its join.
 */

// Fake devices, but no fake prompt: a test allows the microphone by granting it, and one that
// doesn't is turned down, as when a person taps Block. The full Chromium (`channel`): the
// headless shell Playwright uses by default has no getUserMedia ("NotSupportedError", CI on
// 2026-12-17).
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/**
 * This page's own game with its call on, as its Storyteller; the set-up opens by itself, before
 * this device's first call.
 */
async function openCall(page: Page): Promise<Locator> {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await page.goto(board);
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
	return setupOf(page);
}

/** The same with Video on too; closed unanswered, the set-up waits to be opened (a player's report, 2026-12-24). */
async function openVideoCall(page: Page): Promise<Locator> {
	const setup = await openCall(page);
	await setup.getByRole('button', { name: 'Close' }).tap();
	await expect(setup).toHaveCount(0);
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Video', { exact: true }).tap();
	await page.waitForTimeout(500);
	await expect(setup).toHaveCount(0);
	return openSetup(page);
}

/** Opens the set-up from the Call view. */
async function openSetup(page: Page): Promise<Locator> {
	const session = await openPane(page, 'Call');
	await session.getByRole('button', { name: /^Microphone and camera/ }).tap();
	return setupOf(page);
}

/** The voice and video set-up, once it is open. */
async function setupOf(page: Page): Promise<Locator> {
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	await expect(setup).toBeVisible();
	return setup;
}

/** The app opened again on the same game: its set-up is back, as this device never joined. */
async function openAgain(page: Page): Promise<Locator> {
	await page.reload();
	return setupOf(page);
}

test.describe('with a working microphone', () => {
	// Trevor, 2026-12-22, picked "Noise removal": the model runs in the app as it is served, where
	// the Content Security Policy decides what may (voice/voice-filter.ts).
	test('Strong noise removal runs here, and is kept for next time', async ({ page, context }) => {
		await context.grantPermissions(['microphone', 'camera']);
		const blocked: string[] = [];
		page.on('console', (message) => {
			if (/noise removal|Content Security/i.test(message.text())) blocked.push(message.text());
		});
		await withCallService(page);
		await openCall(page);
		const noise = page.getByTestId('call-noise');
		await expect(noise).toHaveText(/Standard/);
		await noise.tap();
		const model = page.waitForResponse(/gtcrn.*\.wasm$/);
		await page.getByRole('option', { name: /^Strong/ }).tap();
		await model;
		const level = page.getByTestId('call-level');
		await page.getByTestId('call-check').tap();
		await expect(level).toHaveAttribute('data-checking', 'true');
		await expect(level).toHaveAttribute('data-checking', 'false', { timeout: 15_000 });
		await expect(page.getByTestId('call-problem')).toHaveText('');
		await expect(noise).toHaveText(/Strong/);
		await openAgain(page);
		await expect(noise).toHaveText(/Strong/);
		expect(blocked).toEqual([]);
	});

	// Trevor, 2026-12-23: "allow setting microphone sensitivity". What it lets through is in
	// voice/voice-cleaner.svelte.test.ts; this is the slider, and that the built app may run it.
	test('Sensitivity is set on the level, or by itself, and is kept for next time', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['microphone', 'camera']);
		const blocked: string[] = [];
		page.on('console', (message) => {
			if (/sensitivity|Content Security/i.test(message.text())) blocked.push(message.text());
		});
		await page.addInitScript(() => {
			const worklets: string[] = [];
			Object.assign(window, { worklets });
			const add = AudioWorklet.prototype.addModule;
			AudioWorklet.prototype.addModule = async function (url, options) {
				await add.call(this, url, options);
				worklets.push(String(url));
			};
		});
		await withCallService(page);
		const setup = await openCall(page);
		const slider = setup.getByRole('slider', { name: 'Sensitivity' });
		await expect(slider).toHaveAttribute('aria-valuetext', 'Everything is sent');
		const level = page.getByTestId('call-level');
		await page.getByTestId('call-check').tap();
		await expect(level).toHaveAttribute('data-sent', 'true');
		// Tapped near its end: only something very loud is sent now, and the fake beep isn't.
		const box = (await slider.boundingBox())!;
		await slider.tap({ position: { x: box.width * 0.95, y: box.height / 2 } });
		await expect(slider).toHaveAttribute('aria-valuetext', /^9\d%$/);
		await expect(level).toHaveAttribute('data-sent', 'false');
		await joinCall(page);
		// The voice being sent goes through it, on the audio thread, whose files no request shows.
		await expect
			.poll(() => page.evaluate(() => (window as unknown as { worklets: string[] }).worklets))
			.toContainEqual(expect.stringMatching(/voice-gate.*\.js$/));
		const again = await openSetup(page);
		await expect(slider).toHaveAttribute('aria-valuetext', /^9\d%$/);
		await again.getByText('Automatic', { exact: true }).tap();
		await expect(slider).toBeDisabled();
		// Push to talk decides by itself.
		await again.getByText('Push to talk', { exact: true }).tap();
		await expect(slider).toHaveAttribute('aria-valuetext', 'Everything is sent');
		await again.getByText('Open microphone', { exact: true }).tap();
		await page.reload();
		await openSetup(page);
		await expect(setup.getByLabel('Automatic')).toBeChecked();
		expect(blocked).toEqual([]);
	});

	test('Check microphone shows the level, and the drop-down lists and keeps the microphones', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['microphone', 'camera']);
		await withCallService(page);
		await openCall(page);
		const level = page.getByTestId('call-level');
		await page.getByTestId('call-check').tap();
		await expect(level).toHaveAttribute('data-checking', 'true');
		// The fake microphone beeps: the level rises above nothing at some point.
		await expect
			.poll(async () => Number(await level.getAttribute('aria-valuenow')), {
				timeout: 6000,
				intervals: [100]
			})
			.toBeGreaterThan(5);
		await expect(page.getByTestId('call-problem')).toHaveText('');

		// Allowed once, the microphones have their names.
		const mic = page.getByTestId('call-mic-device');
		await mic.tap();
		await expect(page.getByRole('option', { name: 'Fake Audio Input 1' })).toBeVisible();
		await page.getByRole('option', { name: 'Fake Audio Input 1' }).tap();
		await expect(mic).toHaveText(/Fake Audio Input 1/);

		// Kept for next time.
		await openAgain(page);
		await expect(page.getByTestId('call-mic-device')).toHaveText(/Fake Audio Input 1/);
	});
});

test('Mirror my camera is a switch beside the camera, kept for next time', async ({ page }) => {
	await withCallService(page);
	const setup = await openCall(page);
	const mirror = setup.locator('[data-scope="switch"][data-part="root"]', {
		hasText: 'Mirror my camera'
	});
	const box = mirror.getByRole('checkbox');
	await expect(box).not.toBeChecked();
	await mirror.locator('[data-part="control"]').tap();
	await expect(box).toBeChecked();
	// Kept for next time, so a rejoin and the next call send the picture mirrored too.
	await openAgain(page);
	await expect(box).toBeChecked();
	await mirror.locator('[data-part="control"]').tap();
	await expect(box).not.toBeChecked();
});

test.describe('with the microphone blocked', () => {
	test('Check microphone says the microphone is blocked and how to allow it on this phone', async ({
		page
	}, testInfo) => {
		await withCallService(page);
		await openCall(page);
		await page.getByTestId('call-check').tap();
		const problem = page.getByTestId('call-problem');
		await expect(problem).toContainText('The microphone is blocked for this site.');
		// The phone project is an iPhone's Safari, the tablet an Android tablet's Chrome.
		await expect(problem).toContainText(
			testInfo.project.name === 'phone' ? 'Website Settings' : 'then Permissions'
		);
		await expect(page.getByTestId('call-level')).toHaveAttribute('data-checking', 'false');
	});
});

/** The video formats each camera stream of `sdp` offers. */
const videoFormats = (sdp: string) =>
	sdp
		.split(/^m=/m)
		.filter((section) => section.startsWith('video'))
		.map((section) => [
			...new Set([...section.matchAll(/^a=rtpmap:\d+ ([^/\r\n]+)/gm)].map((m) => m[1]))
		]);

test('a camera goes out as VP9 only, its small and large pictures apart @data-check', async ({
	page,
	context
}) => {
	test.setTimeout(60_000);
	await context.grantPermissions(['microphone', 'camera']);
	const joins: CallJoin[] = [];
	await withCallService(page, (join) => joins.push(join));
	const setup = await openVideoCall(page);
	await setup.getByTestId('call-camera').tap();
	await joinCall(page);
	await expect.poll(() => joins.length).toBeGreaterThan(0);
	const [{ sdp, tracks }] = joins;
	expect(tracks.map((t) => `${t.kind} ${t.name}`)).toEqual([
		'audio mic',
		'video cam',
		'video cam-large',
		'video screen',
		'audio spare'
	]);
	// The large one waits until someone shows this face big, and the screen's until it is shared.
	const idle = tracks.filter((t) => t.idle).map((t) => t.name);
	expect(idle).toEqual(['cam-large', 'screen', 'spare']);
	const formats = videoFormats(sdp);
	expect(formats).toHaveLength(3);
	for (const offered of formats) {
		expect(offered[0]).toBe('VP9');
		expect(offered.filter((name) => /^(vp8|av1|h26\d)$/i.test(name))).toEqual([]);
	}
});

test('a browser without VP9 joins with its voice, and says why it has no cameras @data-check', async ({
	page,
	context
}) => {
	test.setTimeout(60_000);
	await context.grantPermissions(['microphone', 'camera']);
	await page.addInitScript(() => {
		const all = RTCRtpSender.getCapabilities.bind(RTCRtpSender);
		RTCRtpSender.getCapabilities = (kind) => {
			const found = all(kind);
			return found && { ...found, codecs: found.codecs.filter((c) => !/vp9/i.test(c.mimeType)) };
		};
	});
	const joins: CallJoin[] = [];
	await withCallService(page, (join) => joins.push(join));
	const setup = await openVideoCall(page);
	await expect(setup.getByTestId('call-camera')).toBeDisabled();
	await joinCall(page);
	await expect.poll(() => joins.length).toBeGreaterThan(0);
	expect(joins[0].tracks.map((t) => t.name)).toEqual(['mic', 'spare']);
	expect(videoFormats(joins[0].sdp)).toEqual([]);
	await openSetup(page);
	await expect(setup.getByTestId('call-problem')).toContainText('can only use voice in calls');
});

// Trevor's test on a slow network (2026-12-23): every change of screen ended the call and joined
// it again, seconds of silence each time.
test('the call goes on from one screen to the next, joined once @data-check', async ({
	page,
	context
}) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	const joins: CallJoin[] = [];
	await withCallService(page, (join) => joins.push(join));
	await openCall(page);
	await joinCall(page);
	await expect.poll(() => joins.length).toBe(1);
	// The app opened again on the first setup step joins anew; from there on it stays in.
	await page.goto(`${new URL(page.url()).pathname}/setup`);
	const microphone = page.getByTestId('call-mic').filter({ visible: true });
	await expect(microphone).toBeEnabled();
	await expect.poll(() => joins.length).toBe(2);
	await toBoard(page);
	await expect(microphone).toBeEnabled();
	// Longer than a call waits for its next screen.
	await page.waitForTimeout(1500);
	expect(joins).toHaveLength(2);
	expect(
		await page.evaluate(() => (window as unknown as { mic?: MediaStreamTrack }).mic?.readyState)
	).toBe('live');
});

// The browser's own count of the round trip stands in for the slow network; what a real one does
// to it, and how long each step waits, is in core/sync/call-quality.ts and its test.
test('a camera goes off by itself on a slow connection, and stays on once turned back on', async ({
	page,
	context
}) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	await page.addInitScript(() => {
		Object.assign(window, { trip: 0.05 });
		RTCPeerConnection.prototype.getStats = async () =>
			new Map([
				[
					'pair',
					{
						type: 'candidate-pair',
						id: 'pair',
						timestamp: 0,
						nominated: true,
						currentRoundTripTime: (window as unknown as { trip: number }).trip
					}
				]
			]) as unknown as RTCStatsReport;
	});
	await withCallService(page);
	const setup = await openVideoCall(page);
	await setup.getByTestId('call-camera').tap();
	await joinCall(page);
	const camera = page.getByTestId('call-camera').filter({ visible: true });
	// Pressed is off.
	await expect(camera).toHaveAttribute('aria-pressed', 'false');
	// One look at the connection while it is good.
	await page.waitForTimeout(5000);
	await page.evaluate(() => Object.assign(window, { trip: 0.9 }));
	await expect(camera).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
	await expect(page.getByText('Your connection is slow')).toBeVisible();
	await camera.tap();
	await expect(camera).toHaveAttribute('aria-pressed', 'false');
	await page.waitForTimeout(12_000);
	await expect(camera).toHaveAttribute('aria-pressed', 'false');
});
