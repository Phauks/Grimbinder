import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';

/**
 * Making calls reliable on phones (online play): the call's microphone and camera drop-downs,
 * Mirror my camera, Check microphone, and what a blocked microphone says, on the phone (an
 * iPhone's Safari) and the tablet (Android Chrome). Chromium's fake devices stand in for a real
 * microphone: a beeping "Fake Default Audio Input" and two more. No Realtime app runs in tests,
 * so the call itself says voice is not set up; joining, rejoining, headsets and a mirrored camera
 * are tested against Cloudflare (/mnt/project-files/online-play/cf-reconnect.js) and in
 * core/sync/call-*.test.ts. What a phone offers to send is read from its join, to a pretend room.
 */

// Fake devices, but no fake prompt: a test allows the microphone by granting it, and one that
// doesn't is turned down, as when a person taps Block. The full Chromium (`channel`): the
// headless shell Playwright uses by default has no getUserMedia ("NotSupportedError", CI on
// 2026-12-17).
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/** A new room, as its Storyteller would open it; this page joins it as a player. */
async function openCall(page: Page): Promise<void> {
	const hostKey = randomBytes(32).toString('hex');
	const hostKeyHash = createHash('sha256').update(hostKey).digest('hex');
	// Rooms opened are limited per network address; each test's room gets its own.
	const part = () => Math.floor(Math.random() * 254) + 1;
	const response = await page.request.post('/api/rooms', {
		data: { hostKeyHash },
		headers: { 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` }
	});
	const { code } = (await response.json()) as { code: string };
	await page.goto('/spikes/voice');
	await page.getByRole('textbox', { name: 'Room code' }).fill(code);
	await page.getByRole('button', { name: 'Connect' }).tap();
	await expect(page.getByTestId('voice-status')).toContainText('not set up');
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
		await openCall(page);
		await expect(noise).toHaveText(/Strong/);
		expect(blocked).toEqual([]);
	});

	test('Check microphone shows the level, and the drop-down lists and keeps the microphones', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['microphone', 'camera']);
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
		await openCall(page);
		await expect(page.getByTestId('call-mic-device')).toHaveText(/Fake Audio Input 1/);
	});
});

test('Mirror my camera is a switch beside the camera, kept for next time', async ({ page }) => {
	await openCall(page);
	const mirror = page.locator('[data-scope="switch"][data-part="root"]', {
		hasText: 'Mirror my camera'
	});
	const box = mirror.getByRole('checkbox');
	await expect(box).not.toBeChecked();
	await mirror.locator('[data-part="control"]').tap();
	await expect(box).toBeChecked();
	// Kept for next time, so a rejoin and the next call send the picture mirrored too.
	await openCall(page);
	await expect(box).toBeChecked();
	await mirror.locator('[data-part="control"]').tap();
	await expect(box).not.toBeChecked();
});

test.describe('with the microphone blocked', () => {
	test('Check microphone says the microphone is blocked and how to allow it on this phone', async ({
		page
	}, testInfo) => {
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

interface Join {
	sdp: string;
	tracks: { mid: string; name: string; kind: string }[];
}

/** Joins the call of a pretend room with the camera on; what the phone sent to join. */
async function joinWithCamera(page: Page): Promise<Join> {
	const joined = new Promise<Join>((resolve) => {
		void page.routeWebSocket(/\/api\/room\//, (ws) => {
			ws.onMessage((raw) => {
				const message = JSON.parse(String(raw)) as { type: string } & Join;
				if (message.type === 'voice-ready') {
					ws.send(JSON.stringify({ type: 'voice-ice', iceServers: [] }));
					ws.send(JSON.stringify({ type: 'voice-view', on: true, names: {}, you: 'me' }));
				}
				if (message.type === 'voice-join') resolve(message);
			});
		});
	});
	await page.goto('/spikes/voice');
	await page.getByRole('textbox', { name: 'Room code' }).fill('123456');
	await page.getByRole('button', { name: 'Connect' }).tap();
	await page.getByRole('button', { name: 'Join with camera' }).tap();
	return joined;
}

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
	await context.grantPermissions(['microphone', 'camera']);
	const { sdp, tracks } = await joinWithCamera(page);
	expect(tracks.map((t) => `${t.kind} ${t.name}`)).toEqual([
		'audio mic',
		'video cam',
		'video cam-large'
	]);
	const formats = videoFormats(sdp);
	expect(formats).toHaveLength(2);
	for (const offered of formats) {
		expect(offered[0]).toBe('VP9');
		expect(offered.filter((name) => /^(vp8|av1|h26\d)$/i.test(name))).toEqual([]);
	}
});

test('a browser without VP9 joins with its voice, and says why it has no cameras @data-check', async ({
	page,
	context
}) => {
	await context.grantPermissions(['microphone', 'camera']);
	await page.addInitScript(() => {
		const all = RTCRtpSender.getCapabilities.bind(RTCRtpSender);
		RTCRtpSender.getCapabilities = (kind) => {
			const found = all(kind);
			return found && { ...found, codecs: found.codecs.filter((c) => !/vp9/i.test(c.mimeType)) };
		};
	});
	const { sdp, tracks } = await joinWithCamera(page);
	expect(tracks.map((t) => t.name)).toEqual(['mic']);
	expect(videoFormats(sdp)).toEqual([]);
	await expect(page.getByTestId('voice-status')).toContainText('can only use voice in calls');
});
