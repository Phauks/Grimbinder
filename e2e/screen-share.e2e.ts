import { devices, expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { joinCall } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { takeFirstSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openTab } from './tabs.ts';

// Sharing a screen in the call (Trevor, 2026-12-23: "Build functionality so ppl can share
// screens"). CI has no call service, so a third page stands in for it: it answers each device's
// offer and passes the shared picture on, over real connections. The room's own rules for who may
// share and see are in core/sync/room-screens.test.ts and worker/room-screens.test.ts.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

interface Sent {
	type: string;
	sdp?: string;
	on?: boolean;
	tracks?: { mid: string; name: string }[];
}

/** The call service: `connect` puts a page's call through it, before that page opens a room. */
async function callService(relay: Page) {
	await relay.goto('/about');
	await relay.evaluate(() => {
		const calls: Record<string, RTCPeerConnection> = {};
		const gathered = (pc: RTCPeerConnection) =>
			new Promise<string>((done) => {
				const check = () => {
					if (pc.iceGatheringState === 'complete') done(pc.localDescription!.sdp);
				};
				pc.addEventListener('icegatheringstatechange', check);
				check();
			});
		Object.assign(window, {
			async answer(who: string, sdp: string) {
				const pc = (calls[who] = new RTCPeerConnection());
				await pc.setRemoteDescription({ type: 'offer', sdp });
				await pc.setLocalDescription(await pc.createAnswer());
				return gathered(pc);
			},
			async pass(from: string, mid: string, to: string) {
				const receiver = calls[from].getTransceivers().find((t) => t.mid === mid)!.receiver;
				const sent = calls[to].addTransceiver(receiver.track, { direction: 'sendonly' });
				await calls[to].setLocalDescription(await calls[to].createOffer());
				return { sdp: await gathered(calls[to]), mid: sent.mid! };
			},
			answered: (who: string, sdp: string) =>
				calls[who].setRemoteDescription({ type: 'answer', sdp })
		});
	});
	const on = <T>(name: string, ...args: string[]) =>
		relay.evaluate(
			([name, args]) =>
				(window as unknown as Record<string, (...args: string[]) => Promise<unknown>>)[name](
					...args
				),
			[name, args] as const
		) as Promise<T>;

	const people: Record<string, { ws: WebSocketRoute; view?: object; you?: string }> = {};
	let sharer: { who: string; mid: string } | undefined;
	let screenOf: string | undefined;
	const tell = (who: string, message: object) => people[who].ws.send(JSON.stringify(message));
	const tellAll = () => {
		for (const [who, { view }] of Object.entries(people))
			if (view) tell(who, { ...view, ...(screenOf && { screen: screenOf }) });
	};

	async function heard(who: string, message: Sent): Promise<boolean> {
		if (message.type === 'voice-join') {
			const mid = message.tracks?.find((track) => track.name === 'screen')?.mid;
			if (who === 'sharer' && mid) sharer = { who, mid };
			// Someone with no seat yet only listens, and sends no offer.
			const sdp = message.sdp ? await on<string>('answer', who, message.sdp) : undefined;
			tell(who, { type: 'voice-joined', sdp });
		} else if (message.type === 'voice-answer') await on('answered', who, message.sdp!);
		else if (message.type === 'voice-screen') {
			screenOf = message.on ? people.sharer.you : undefined;
			tellAll();
			if (!message.on || !sharer) return true;
			const { sdp, mid } = await on<{ sdp: string; mid: string }>(
				'pass',
				sharer.who,
				sharer.mid,
				'watcher'
			);
			const tracks = [{ mid, speaker: screenOf, track: 'screen' }];
			tell('watcher', { type: 'voice-offer', sdp, tracks });
		} else return false;
		return true;
	}

	return async (page: Page, who: 'sharer' | 'watcher') => {
		await page.routeWebSocket(/\/api\/room/, (ws) => {
			const room = ws.connectToServer();
			people[who] = { ws };
			let ready = false;
			room.onMessage((data) => {
				const message = JSON.parse(String(data)) as { type: string; you?: string };
				// The server has no call service: said once as each device opens, and again for all else.
				if (message.type === 'voice-unavailable') {
					if (!ready) tell(who, { type: 'voice-ice', iceServers: [] });
					ready = true;
				} else if (message.type === 'voice-view') {
					Object.assign(people[who], { view: message, you: message.you });
					tellAll();
				} else if (message.type !== 'voice-error') ws.send(data);
			});
			ws.onMessage(async (data) => {
				if (!(await heard(who, JSON.parse(String(data)) as Sent))) room.send(data);
			});
		});
	};
}

/** The colour in the middle of the shared picture on `page`. */
const colour = (page: Page) =>
	page
		.getByTestId('shared-screen')
		.locator('.picture video')
		.evaluate((video: HTMLVideoElement) => {
			const canvas = document.createElement('canvas');
			const draw = canvas.getContext('2d')!;
			draw.drawImage(video, 0, 0, canvas.width, canvas.height);
			const [r, g, b] = draw.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
			return g > 100 && r < 80 && b < 80 ? 'green' : `${r} ${g} ${b}`;
		});

test('a player shares their screen, and it takes the place of the board', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(60_000);
	page.setDefaultTimeout(8_000);
	const connect = await callService(await (await browser.newContext()).newPage());
	await page.context().grantPermissions(['microphone', 'camera']);
	await connect(page, 'watcher');

	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const call = await openPane(page, 'Call');
	for (const name of ['Voice', 'Video', 'Screen sharing']) {
		const choice = call.getByRole('checkbox', { name, exact: true });
		await expect(choice).not.toBeChecked();
		await call.getByText(name, { exact: true }).tap();
		// The first of them opens the call's set-up on this device.
		if (name === 'Voice') await joinCall(page);
		await expect(choice).toBeChecked();
	}
	await closePane(page);

	// Only a computer can share its screen, whatever the Storyteller plays on.
	const laptop = await browser.newContext({
		...devices['Desktop Chrome'],
		hasTouch: true,
		viewport: { width: 1366, height: 768 },
		permissions: ['microphone', 'camera'],
		baseURL: testInfo.project.use.baseURL
	});
	const ann = await laptop.newPage();
	ann.setDefaultTimeout(8_000);
	await connect(ann, 'sharer');
	// The browser's own picker can't be used from a test: a green picture is what was chosen.
	await ann.addInitScript(() => {
		navigator.mediaDevices.getDisplayMedia = async () => {
			const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
			const draw = canvas.getContext('2d')!;
			setInterval(() => {
				draw.fillStyle = '#00a000';
				draw.fillRect(0, 0, canvas.width, canvas.height);
			}, 100);
			return canvas.captureStream(5);
		};
	});
	await ann.goto(`/join/${code}`);
	await takeFirstSeat(ann, 'Ann');
	await joinCall(ann);
	await openTab(ann, 'Call');
	const share = ann.getByTestId('share-screen');
	await expect(share).toHaveText('Share your screen');
	await share.tap();
	await expect(share).toHaveText('Stop sharing');
	await expect(ann.getByRole('heading', { name: 'You are sharing your screen' })).toBeVisible();

	const shown = page.getByTestId('shared-screen');
	await expect(shown.getByRole('heading', { name: "Ann's screen" })).toBeVisible();
	await expect.poll(() => colour(page), { timeout: 15_000 }).toBe('green');
	await page.screenshot({ path: `test-results/screen-share-${testInfo.project.name}.png` });
	await ann.screenshot({ path: `test-results/screen-share-own-${testInfo.project.name}.png` });

	// The board and back, on this device alone.
	await shown.getByRole('button', { name: 'Show the board' }).tap();
	await expect(shown).toHaveCount(0);
	await expect(ann.getByTestId('shared-screen')).toBeVisible();
	await page.getByTestId('shared-screen-again').tap();
	await expect(shown).toBeVisible();

	// In the middle of the board instead (Trevor, 2026-12-24: "Allow both"), clear of every seat.
	const yours = await openPane(page, 'Call');
	await yours.getByText('In the middle', { exact: true }).tap();
	await closePane(page);
	const seat = page.getByRole('button', { name: /Ann/ }).first();
	await expect(shown).toBeVisible();
	await expect(seat).toBeVisible();
	await expect.poll(() => colour(page), { timeout: 15_000 }).toBe('green');
	await page.screenshot({ path: `test-results/screen-middle-${testInfo.project.name}.png` });
	await shown.getByRole('button', { name: 'Full screen' }).tap();
	await expect(shown.getByRole('button', { name: 'Show the board' })).toBeVisible();
	await shown.getByRole('button', { name: 'Full screen' }).tap();
	await expect(seat).toBeVisible();
	await ann.getByText('In the middle', { exact: true }).tap();
	await ann.screenshot({ path: `test-results/screen-middle-own-${testInfo.project.name}.png` });

	await share.tap();
	await expect(shown).toHaveCount(0);
	await expect(ann.getByTestId('shared-screen')).toHaveCount(0);
	await expect(share).toHaveText('Share your screen');
	await laptop.close();
});
