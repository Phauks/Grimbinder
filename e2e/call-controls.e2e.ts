import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { joinCall, withCallService } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { takeFirstSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openTab } from './tabs.ts';

// Where your own microphone and camera are (Trevor, 2026-12-22: "A: Middle of the bottom bar"):
// in a phone's bottom bar on every tab, and in the top bar where the pane is beside the board, as
// on the tablet. Your own face is on your own seat, so the middle covers nobody's.
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/** The Storyteller's board, its room open and the call's voice and video on. */
async function gameWithCall(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	await expect(page.getByTestId('call-controls')).toHaveCount(0);
	const session = await openPane(page, 'Call');
	for (const name of ['Voice', 'Video']) {
		await session.getByText(name, { exact: true }).tap();
		await expect(session.getByRole('checkbox', { name, exact: true })).toBeChecked();
	}
	return { board, code };
}

// A tablet held upright has the narrowest bar beside the pane: with the room open and the call on,
// the timer at its end was cut off (2026-12-24). What the pane also opens gives way instead.
test("the Storyteller's top bar ends on the board with the call on", async ({ page }, testInfo) => {
	test.skip(testInfo.project.name === 'phone', 'the pane is beside the board on a tablet');
	await gameWithCall(page);
	const bar = page.getByRole('toolbar', { name: 'Binder' });
	await expect(bar.getByTestId('call-mic')).toBeVisible();
	for (const width of [800, 820, 900, 1024, 1240, 1277, 1400]) {
		await page.setViewportSize({ width, height: 1000 });
		await expect
			.poll(
				() =>
					bar.evaluate((row) => {
						const shown = [...row.querySelectorAll('button')].filter((one) => one.offsetWidth);
						const ends = shown.map((one) => one.getBoundingClientRect().right);
						return Math.max(...ends) - row.getBoundingClientRect().right;
					}),
				`at ${width}`
			)
			.toBeLessThanOrEqual(0);
		await expect(bar.getByRole('button', { name: 'Script', exact: true })).toHaveCount(
			width < 1080 ? 0 : 1
		);
	}
	// On the narrowest, the timer's Start is a press on its clock away, with the rest of it.
	await page.setViewportSize({ width: 800, height: 1000 });
	await expect(bar.getByRole('button', { name: 'Start timer' })).toBeHidden();
	await bar.getByRole('button', { name: /^Day timer/ }).tap();
	await expect(
		page.getByRole('dialog', { name: 'Day timer' }).getByRole('button', { name: 'Start timer' })
	).toBeVisible();
});

test('your microphone and camera are on every tab, and your face on your own seat', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const onPhone = testInfo.project.name === 'phone';
	const { code } = await gameWithCall(page);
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
	const mic = phone.getByTestId('call-mic');
	const camera = phone.getByTestId('call-camera');

	// With no seat, your own face is in the middle, and you only listen; once you sit, it is on
	// your seat, and you set up what you send.
	await openTab(phone, 'Grim');
	const own = phone.getByTestId('board-centre-call').getByTestId('call-own-face');
	await expect(own).toBeVisible();
	await expect(mic).toBeDisabled();
	await expect(camera).toBeDisabled();
	await takeFirstSeat(phone, 'Ann');
	await joinCall(phone);
	await expect(own).toHaveCount(0);

	// On every tab, big enough to tap, and over no tab.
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

	await camera.tap();
	await expect(camera).toHaveAccessibleName('Turn camera off');
	const seat = phone.getByTestId('grim-seat').first();
	const face = seat.getByTestId('seat-camera').locator('video');
	await expect(face).toBeVisible();
	// Held at its last picture behind a dialog or sheet, and going again after it (Trevor,
	// 2026-12-24): blurring faces that move was most of a big call's work.
	const held = () => face.evaluate((video: HTMLVideoElement) => video.paused);
	await expect.poll(held).toBe(false);
	await seat.tap();
	await expect(phone.getByRole('dialog')).toBeVisible();
	await expect.poll(held).toBe(true);
	await phone.keyboard.press('Escape');
	await expect(phone.getByRole('dialog')).toHaveCount(0);
	await expect.poll(held).toBe(false);
	if (process.env.SHOTS) {
		await phone.screenshot({ path: `${process.env.SHOTS}/${testInfo.project.name}-me.png` });
		await page.screenshot({ path: `${process.env.SHOTS}/${testInfo.project.name}-st.png` });
	}
	await context.close();
});

// Trevor (2026-12-28): "Don't show the icons for video if video is off, same for voice, allow a
// toggle for reactions as well".
test('the call has a button only for what the room has on, and the tabs stay put', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const { code } = await gameWithCall(page);
	const context = await browser.newContext({ ...testInfo.project.use });
	const player = await context.newPage();
	await player.goto(`/join/${code}`);
	const devices = [page, player];
	const buttons = (device: Page) => device.getByTestId('call-controls').getByRole('button');
	const theirs = player.getByTestId('call-switch');
	const has = async (count: number) => {
		for (const device of devices) await expect(buttons(device)).toHaveCount(count);
	};
	const flip = (name: string) =>
		page.getByTestId('call-switch').getByText(name, { exact: true }).tap();
	const tabs = async () =>
		testInfo.project.name === 'phone'
			? await player
					.getByTestId('player-screen-bar')
					.getByRole('tab')
					.evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().left)))
			: [];

	await has(3);
	await openTab(player, 'Call');
	await expect(theirs.getByRole('checkbox', { name: 'Reactions', exact: true })).toBeDisabled();
	const before = await tabs();
	await flip('Video');
	await has(2);
	for (const device of devices) await expect(device.getByTestId('call-camera')).toHaveCount(0);
	await flip('Reactions');
	await has(1);
	for (const device of devices) await expect(device.getByTestId('call-mic')).toBeVisible();
	await expect(theirs.getByRole('checkbox', { name: 'Reactions', exact: true })).not.toBeChecked();
	expect(await tabs()).toEqual(before);
	if (process.env.SHOTS)
		for (const [i, device] of devices.entries())
			await device.screenshot({
				path: `${process.env.SHOTS}/${testInfo.project.name}-one-${i}.png`
			});
	await flip('Video');
	await flip('Voice');
	await has(1);
	for (const device of devices) await expect(device.getByTestId('call-camera')).toBeVisible();
	await flip('Voice');
	await flip('Reactions');
	await has(3);
	await context.close();
});

/** Lets the test say, in the room's place, whose connection is slow: whoever sits in seat one, and the Storyteller. */
async function slowSeatOne(page: Page): Promise<(slow: boolean) => void> {
	let tell: ((slow: boolean) => void) | undefined;
	await page.routeWebSocket(/\/api\/room/, (device) => {
		const room = device.connectToServer();
		let seats: Record<string, string> = {};
		room.onMessage((data) => {
			const message = JSON.parse(String(data)) as { type: string; seats?: typeof seats };
			if (message.type === 'voice-view') seats = message.seats ?? {};
			device.send(data);
		});
		device.onMessage((data) => room.send(data));
		tell = (slow) =>
			device.send(
				JSON.stringify({
					type: 'voice-slows',
					speakers: slow ? [...Object.keys(seats).slice(0, 1), 'storyteller'] : []
				})
			);
	});
	return (slow) => tell?.(slow);
}

// Trevor (2026-12-24) picked "A: Small signal bars by the name".
test('a slow connection puts signal bars by the name on the seat, for everyone', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const tellBoard = await slowSeatOne(page);
	const { code } = await gameWithCall(page);
	await closePane(page);
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	const tellPhone = await slowSeatOne(phone);
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	await takeFirstSeat(phone, 'Ann');

	const seats = [page.getByTestId('seat').first(), phone.getByTestId('grim-seat').first()];
	for (const seat of seats) {
		await expect(seat.getByTestId('token-player-name')).toContainText('Ann');
		await expect(seat.getByTestId('signal-bars')).toHaveCount(0);
	}
	// Said again until it shows: the call hears who took the seat a moment after the board does.
	for (const [i, tell] of [tellBoard, tellPhone].entries())
		await expect(async () => {
			tell(true);
			await expect(seats[i]!.getByTestId('signal-bars')).toBeVisible({ timeout: 500 });
		}).toPass({ timeout: 10_000 });
	// Faces have it too: the Storyteller's, in the middle.
	const face = page.getByTestId('board-centre-call');
	await expect(face.getByRole('img', { name: 'Slow connection' })).toBeVisible();
	await expect(page.getByTestId('signal-bars')).toHaveCount(2);
	await expect(page.getByRole('button', { name: /Ann.*slow connection/ })).toBeVisible();
	await expect(phone.getByRole('button', { name: /Ann.*Slow connection/ })).toBeVisible();
	if (process.env.SHOTS) {
		await phone.screenshot({ path: `${process.env.SHOTS}/${testInfo.project.name}-slow-me.png` });
		await page.screenshot({ path: `${process.env.SHOTS}/${testInfo.project.name}-slow-st.png` });
	}
	for (const tell of [tellBoard, tellPhone]) tell(false);
	for (const seat of seats) await expect(seat.getByTestId('signal-bars')).toHaveCount(0);
	await context.close();
});

// Trevor (2026-12-23): "see bottom bar, things were in different lines and lost space".
test('on the setup steps they share a line with Back and the next step where all fit', async ({
	page
}, testInfo) => {
	const { board } = await gameWithCall(page);
	await page.goto(`${board}/setup`);
	const nav = page.locator('.setup-nav');
	const call = nav.getByTestId('call-controls');
	await expect(call).toBeVisible();
	const bar = (await nav.boundingBox())!;
	const back = (await nav.locator('[data-way-back]').boundingBox())!;
	const mid = (await call.boundingBox())!;
	const next = (await nav.getByTestId('setup-next').boundingBox())!;
	const width = page.viewportSize()!.width;
	expect(mid.x + mid.width / 2).toBeCloseTo(width / 2, -1);
	expect(next.x + next.width).toBeLessThanOrEqual(width);
	if (testInfo.project.name === 'phone') {
		// Too narrow for all three: above the other two, over neither.
		expect(mid.y + mid.height).toBeLessThanOrEqual(Math.min(back.y, next.y));
	} else {
		expect(mid.y).toBeCloseTo(back.y, 0);
		expect(mid.y).toBeCloseTo(next.y, 0);
		expect(back.x + back.width).toBeLessThan(mid.x);
		expect(mid.x + mid.width).toBeLessThan(next.x);
	}
	// The page keeps just the bar's height under it, on one line or two.
	const room = await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom));
	expect(room - bar.height).toBeGreaterThanOrEqual(0);
	expect(room - bar.height).toBeLessThan(24);
});

test('on a laptop, the top bar runs to the pane over the faces beside the board', async ({
	page
}, testInfo) => {
	// Its own screen size, so once is enough.
	test.skip(testInfo.project.name !== 'phone');
	// In a call the words need this much beside the open sidebar, whose Close button is in the row
	// too (M248); at 1280 they are icons until it is closed.
	await page.setViewportSize({ width: 1366, height: 768 });
	await withCallService(page);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await page.goto(board);
	const bar = page.getByRole('toolbar', { name: 'Binder' });
	const timer = bar.getByTestId('day-timer');
	const pane = await openPane(page, 'Call');
	const before = { timer: await timer.boundingBox(), bar: await bar.boundingBox() };

	await pane.getByText('Voice', { exact: true }).tap();
	await joinCall(page);
	await pane.getByText('Beside the board', { exact: true }).tap();
	const faces = page.getByTestId('call-panel');
	await expect(faces).toBeVisible();
	// The bar keeps its width and the clock its place, next to the pane; the faces start under it.
	expect(await bar.boundingBox()).toEqual(before.bar);
	expect(await timer.boundingBox()).toEqual(before.timer);
	expect((await faces.boundingBox())!.y).toBeGreaterThanOrEqual(before.bar!.y + before.bar!.height);
	// Every button's words are on one line, and none reaches the next.
	const words = bar.locator('.tool-label');
	await expect(words).toHaveText(['Script', 'Info tokens', 'Share']);
	for (const word of await words.all())
		expect(await word.evaluate((el) => el.getClientRects().length)).toBe(1);
	const edges = await bar
		.getByRole('button')
		.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()));
	for (const [i, edge] of edges.slice(1).entries())
		expect(edge.left).toBeGreaterThanOrEqual(edges[i].right - 1);
});

// Trevor (2026-12-24): "In game I want ability to see ping, latency, and upload/download speeds
// as part of game info".
test('Game info says how this device’s connection is, for the Storyteller and a player', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const { code } = await gameWithCall(page);
	await closePane(page);
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	await phone.getByTestId('grim-game-info').tap();
	await page.getByTestId('mode-menu').tap();
	for (const [who, device] of Object.entries({ st: page, me: phone })) {
		const connection = device.getByTestId('connection');
		await expect(connection.locator('dt')).toHaveText(['Ping', 'Latency', 'Download', 'Upload']);
		const figures = connection.locator('dd');
		// The room is asked every 10 seconds; the call isn't running here, so it has no latency.
		await expect(figures.nth(0)).toHaveText(/^\s*\d+ ms$/, { timeout: 25_000 });
		for (const at of [1, 2, 3]) await expect(figures.nth(at)).toHaveText('None');
		await connection.getByRole('button', { name: 'Test speed' }).tap();
		for (const at of [2, 3])
			await expect(figures.nth(at)).toHaveText(/^[\d.,]+ Mbps$/, { timeout: 25_000 });
		// Every figure stays inside its own column.
		for (const figure of await figures.all())
			expect(await figure.evaluate((dd) => dd.scrollWidth <= dd.clientWidth)).toBe(true);
		if (process.env.SHOTS)
			await device.screenshot({
				path: `${process.env.SHOTS}/${testInfo.project.name}-info-${who}.png`
			});
	}
	await context.close();
});
