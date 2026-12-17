import { openSettingsDialog } from './shell.ts';
import {
	paneDay,
	boardTimer,
	openPane,
	closePane,
	closeTimerSheet,
	timerControls
} from './players.ts';
import { expectInRoom } from './player-status.ts';
import { expect, test, type Page } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';

// Back to town (plan U2, Trevor 2026-10-26: "Back to town button on storyteller, which buzzes
// or makes music on other phones when picked"): the board's ⋯ calls every phone in the room.

async function startGame(page: Page) {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	return new URL(page.url()).pathname;
}

test('Back to town makes every phone in the room sound and vibrate', async ({
	page,
	browser
}, testInfo) => {
	const board = await startGame(page);
	// On the day timer (Trevor, 2026-11-01), not in the pane, and always available (2026-11-02).
	const timer = page.locator('.toolbar-timer').getByTestId('day-timer');
	const before = (await timer.boundingBox())!;
	await expect(
		(await timerControls(page)).getByRole('button', { name: 'Back to town' })
	).toBeEnabled();
	await closeTimerSheet(page);
	const session = await openPane(page, 'Session');
	await expect(session.getByRole('button', { name: 'Back to town' })).toHaveCount(0);
	await closePane(page);

	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	// Records the phone's vibrations and sounds, which a test can't feel or hear.
	await phone.addInitScript(() => {
		const calls: string[] = [];
		(window as unknown as { alerts: string[] }).alerts = calls;
		navigator.vibrate = () => (calls.push('vibrate'), true);
		const start = OscillatorNode.prototype.start;
		OscillatorNode.prototype.start = function (when?: number) {
			if (!calls.includes('sound')) calls.push('sound');
			start.call(this, when);
		};
	});
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	// Any tap lets the page make sounds later (browsers' rule).
	await phone.getByRole('tab', { name: 'Script' }).tap();

	await page.goto(board);
	expect((await timer.boundingBox())!.width).toBe(before.width);
	const call = (await timerControls(page)).getByRole('button', { name: 'Back to town' });
	await expect(call).toBeEnabled();
	// A Cancel/Confirm sheet first (Trevor, 2026-10-27): Cancel calls nobody.
	const confirm = page.getByRole('alertdialog', { name: 'Back to town?' });
	await call.tap();
	await confirm.getByRole('button', { name: 'Cancel' }).tap();
	await expect(confirm).toBeHidden();
	await page.waitForTimeout(500);
	expect(await phone.evaluate(() => (window as unknown as { alerts: string[] }).alerts)).toEqual(
		[]
	);
	await call.tap();
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(confirm).toBeHidden();

	await expect(phone.getByText('Back to town', { exact: true })).toBeVisible();
	await expect
		.poll(() => phone.evaluate(() => (window as unknown as { alerts: string[] }).alerts))
		.toEqual(['vibrate', 'sound']);

	// From the grim cover too, which stays up (Trevor, 2026-10-27). The room takes one call
	// at a time, so the call above is the one the phone hears.
	await closeTimerSheet(page);
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await cover.getByRole('button', { name: 'Back to town' }).tap();
	await expect(confirm).toBeVisible();
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(confirm).toBeHidden();
	await expect(cover).toBeVisible();
	await phoneContext.close();
});

// Trevor, 2026-11-02: "Back to town button should always be available, even if timer is not
// complete". Before the time is up, and with no room, it still asks and stops the timer.
test('Back to town can be called before the time is up, and stops the timer', async ({ page }) => {
	await page.clock.install();
	await startGame(page);
	const timer = await timerControls(page);
	const call = timer.getByRole('button', { name: 'Back to town' });
	await timer.getByRole('button', { name: 'Start timer' }).tap();
	await page.clock.runFor(10_000);
	await expect(timer.getByRole('timer')).toHaveText('3:50');
	// Not lit yet, but there to tap.
	await expect(call).toBeEnabled();
	await expect(call).not.toHaveAttribute('data-lit', '');
	await call.tap();
	const confirm = page.getByRole('alertdialog', { name: 'Back to town?' });
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(confirm).toBeHidden();
	// No room here, so no phones were reached, and it says so; the timer stops all the same.
	await expect(page.getByText('Couldn’t reach the players’ phones.')).toBeVisible();
	await expect(timer.getByRole('button', { name: 'Start timer' })).toBeVisible();
	await page.clock.runFor(10_000);
	await expect(timer.getByRole('timer')).toHaveText('3:50');
	await expect(page.getByText('Couldn’t reach the players’ phones.')).toBeHidden();
	// Running out calls Back to town by itself (Trevor, 2026-11-15), saying nothing without a
	// room: the toast is only for a call the Storyteller made.
	await timer.getByRole('button', { name: 'Start timer' }).tap();
	await page.clock.runFor(231_000);
	await expect(timer.getByRole('timer')).toHaveText('0:00');
	await expect(page.getByRole('alertdialog', { name: 'Back to town?' })).toHaveCount(0);
	await expect(page.getByText('Couldn’t reach the players’ phones.')).toHaveCount(0);

	// The same in the timer's sheet and on the grim cover.
	const dayTimer = await boardTimer(page);
	await expect(dayTimer.getByRole('button', { name: 'Back to town' })).toBeEnabled();
	// At the timer's front, as on the board's (Trevor, 2026-11-02).
	expect(await dayTimer.evaluate((el) => el.firstElementChild?.getAttribute('aria-label'))).toBe(
		'Back to town'
	);
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('timer-sheet')).toBeHidden();
	await page.getByTestId('cover-button').tap();
	await expect(
		page
			.getByRole('dialog', { name: 'Screen covered' })
			.getByRole('button', { name: 'Back to town' })
	).toBeEnabled();
});

// Trevor, 2026-11-03: "clicking into the timer on grim screen, i do not see the back to town
// button ... making sure the component in day view and in this view are the same component".
// The Timer sheet opened from the board's timer and the day view's timer are one DayTimer with
// the same buttons, Back to town first; only the clock differs (it opens the sheet, or, inside
// it, switches the count mode).
test('the timer opened from the grim screen is the day view’s timer, Back to town included', async ({
	page
}) => {
	await startGame(page);
	const buttons = (timer: ReturnType<Page['getByTestId']>) =>
		timer.evaluate((el) =>
			[...el.querySelectorAll(':scope > button:not(.mode)')].map((b) =>
				b.getAttribute('aria-label')
			)
		);

	await page
		.locator('.toolbar-timer')
		.getByRole('button', { name: /^Day timer, .*; open its controls$/ })
		.tap();
	const sheet = page.getByTestId('timer-sheet');
	const sheetTimer = sheet.getByTestId('day-timer');
	const fromGrim = await buttons(sheetTimer);
	expect(fromGrim[0]).toBe('Back to town');
	await expect(sheetTimer.getByRole('button', { name: 'Back to town' })).toBeEnabled();
	// It works there too: Cancel/Confirm, as everywhere.
	await sheetTimer.getByRole('button', { name: 'Back to town' }).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Back to town?' });
	await expect(confirm).toBeVisible();
	await confirm.getByRole('button', { name: 'Cancel' }).tap();
	await expect(confirm).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// The grim cover's timer is the toolbar's timer, Back to town at its front (Trevor,
	// 2026-11-03), with no Back to town of its own beside it.
	const boardButtons = await buttons(page.locator('.toolbar-timer').getByTestId('day-timer'));
	expect(boardButtons[0]).toBe('Back to town');
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	expect(await buttons(cover.getByTestId('day-timer'))).toEqual(boardButtons);
	await expect(cover.getByRole('button', { name: 'Back to town' })).toHaveCount(1);
	await cover.getByRole('button', { name: 'Close' }).tap();
	await expect(cover).toBeHidden();
	// The Day has no timer of its own: the board's is the one (Trevor, 2026-11-16).
	const day = await paneDay(page);
	await expect(day.getByTestId('day-timer')).toHaveCount(0);
});

// Trevor, 2026-11-06: "Remove each phones own choice for back to town": every phone plays the
// Storyteller's pick. Since 2026-11-19 ("lets identify the full sound flow") the pick is Back to
// town's row in Settings > Sound, Game moments, from the one list of game sounds, and the confirm
// sheet only confirms.
test('Back to town sends the sound set for it in Settings, or none', async ({
	page,
	browser
}, testInfo) => {
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	const fetched: string[] = [];
	phone.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.startsWith('/sounds/board/')) fetched.push(path);
	});
	await phone.addInitScript(() => {
		const calls: string[] = [];
		(window as unknown as { alerts: string[] }).alerts = calls;
		navigator.vibrate = () => (calls.push('vibrate'), true);
		const start = OscillatorNode.prototype.start;
		OscillatorNode.prototype.start = function (when?: number) {
			if (!calls.includes('sound')) calls.push('sound');
			start.call(this, when);
		};
	});
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	await phone.getByRole('tab', { name: 'Script' }).tap();

	await page.goto(board);
	const settings = await openSettingsDialog(page);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound' })
		.tap();
	const sound = settings.getByRole('combobox', { name: 'Back to town' });
	// The clock tower until the Storyteller picks another.
	await expect(sound).toContainText('Clock tower chimes');
	await sound.tap();
	// None: the phone only vibrates, so what it plays is the Storyteller's pick, not its own.
	await page.getByRole('option', { name: 'None', exact: true }).tap();
	await expect(sound).toContainText('None');
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(settings).toBeHidden();

	const confirm = page.getByRole('alertdialog', { name: 'Back to town?' });
	await (await timerControls(page)).getByRole('button', { name: 'Back to town' }).tap();
	await expect(confirm.getByRole('combobox')).toHaveCount(0);
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(confirm).toBeHidden();
	await expect(phone.getByText('Back to town', { exact: true })).toBeVisible();
	await expect
		.poll(() => phone.evaluate(() => (window as unknown as { alerts: string[] }).alerts))
		.toEqual(['vibrate']);
	await phone.waitForTimeout(500);
	expect(await phone.evaluate(() => (window as unknown as { alerts: string[] }).alerts)).toEqual([
		'vibrate'
	]);
	expect(fetched).toEqual([]);
	await phoneContext.close();
});

// Trevor, 2026-11-15: "If timer goes down to 0, should activate back to town. Such as
// subtracting". Reaching 0:00 calls every phone, with no confirm, however it gets there.
test('the day timer reaching 0:00 calls Back to town, even by taking time off', async ({
	page,
	browser
}, testInfo) => {
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.addInitScript(() => {
		const calls: string[] = [];
		(window as unknown as { alerts: string[] }).alerts = calls;
		navigator.vibrate = () => (calls.push('vibrate'), true);
	});
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	await phone.getByRole('tab', { name: 'Script' }).tap();

	await page.goto(board);
	await page
		.locator('.toolbar-timer')
		.getByRole('button', { name: /^Day timer, .*; open its controls$/ })
		.tap();
	const timer = page.getByTestId('timer-sheet').getByTestId('day-timer');
	const clock = timer.getByRole('timer');
	const less = timer.getByRole('button', { name: '30 seconds less' });
	// Taken down to 0:30, nobody is called yet.
	while ((await clock.textContent()) !== '0:30') await less.tap();
	await page.waitForTimeout(500);
	await expect(phone.getByText('Back to town', { exact: true })).toHaveCount(0);
	expect(await phone.evaluate(() => (window as unknown as { alerts: string[] }).alerts)).toEqual(
		[]
	);
	await less.tap();
	await expect(clock).toHaveText('0:00');
	// No confirm sheet, and the phone is called.
	await expect(page.getByRole('alertdialog', { name: 'Back to town?' })).toHaveCount(0);
	await expect(phone.getByText('Back to town', { exact: true })).toBeVisible();
	await expect
		.poll(() => phone.evaluate(() => (window as unknown as { alerts: string[] }).alerts))
		.toContain('vibrate');
	await phoneContext.close();
});
