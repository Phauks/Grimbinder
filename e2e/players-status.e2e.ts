import {
	closePane,
	boardTimer as openBoardTimer,
	paneIsSheet,
	paneButton,
	timerControls,
	timerSettings
} from './players.ts';
import { walkThrough } from './night-step.ts';
import { expectInRoom } from './player-status.ts';
import { expect, test } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { pickNumber } from './number-select.ts';

// The Storyteller's day timer on players' phones (Trevor, 2026-10-26: "timer populates on
// other screens, as sun not timer (sun or timer for players)"; the Storyteller decides), in a
// status line for where the game is up to ("During Town Phase, it says Town, during night it
// says night ... and also reiterates which day it is").

test("players' phones show where the game is up to, with the day timer as a sun or the clock", async ({
	page,
	browser
}, testInfo) => {
	// Two devices walk setup, a night and a day, with no single slow step: on CI's tablet
	// project the whole walk takes about 28 s of its 30 s (run 50129341733 timed out on both tries).
	test.slow();
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Grimoire' }).tap();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	const status = phone.getByTestId('players-status');
	const shown = phone.getByTestId('players-timer');
	// Setup, and the count of phones in the room with no seat: this one.
	await expect(status).toHaveText(/^Setup\s*\+1$/);
	// Beside Setup, a candle for each seat by default (Trevor, 2026-10-28), lit once a phone sits
	// there; nobody sits yet, and this phone is in the room without a seat.
	const setupSky = phone.getByTestId('players-setup-sky');
	await expect(setupSky).toHaveAttribute('data-look', 'candles');
	const seatCount = await page.getByRole('button', { name: /^Seat \d+:/ }).count();
	await expect(setupSky.locator('.candle')).toHaveCount(seatCount);
	await expect(setupSky.locator('.candle[data-state="lit"]')).toHaveCount(0);
	await expect(setupSky).toHaveAttribute(
		'aria-label',
		`0 of ${seatCount} seats with a player here. 1 more unassigned`
	);
	// The Storyteller can show the town at dusk instead, from Game settings; not from the
	// timer's controls (Trevor, 2026-11-02: "does not belong in timer").
	await page.getByRole('button', { name: /^Day timer, .*; open its controls$/ }).tap();
	const timerSheet = page.getByTestId('timer-controls');
	await expect(
		timerSheet.getByRole('combobox', { name: 'Picture before the game starts' })
	).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(timerSheet).toBeHidden();
	await paneButton(page, 'Session', 'Game settings');
	const gameSettings = page.getByRole('dialog', { name: 'Game settings' });
	await gameSettings.getByRole('tab', { name: 'Players’ devices' }).tap();
	await gameSettings.getByRole('combobox', { name: 'Picture before the game starts' }).tap();
	await page.getByRole('option', { name: 'Town', exact: true }).tap();
	await expect(setupSky).toHaveAttribute('data-look', 'town');
	await gameSettings.getByRole('combobox', { name: 'Picture before the game starts' }).tap();
	await page.getByRole('option', { name: 'Candles', exact: true }).tap();
	await expect(setupSky).toHaveAttribute('data-look', 'candles');
	await gameSettings.getByRole('button', { name: 'Close' }).tap();
	await expect(gameSettings).toBeHidden();
	// Alone on its row, across the whole of it (Trevor, 2026-10-27: "the game status bar should
	// then take up the entire horizontal of that line area").
	const across = (await status.locator('xpath=..').boundingBox())!.width;
	expect((await status.boundingBox())!.width).toBeGreaterThan(across * 0.95);

	// One character, so the bank offers Start game; the first night shows no timer.
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const seat = page.locator('[data-scope="drawer"][data-part="content"]');
	await seat.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Imp', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seat).toBeHidden();
	const bank = page.getByRole('list', { name: 'Reminder bank' }).locator('..');
	await bank.getByRole('button', { name: 'Start game', exact: true }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	const strip = walkThrough(page);
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(strip).toBeVisible();
	await expect(status).toHaveText('Night 1');
	const night = (await status.boundingBox())!;
	const nightWidth = night.width;
	await expect(shown).toHaveCount(0);
	// The night fills the sun's space with its own sky, a moon and stars (Trevor, 2026-10-28:
	// "at night, we should show some moons and stars, not just blank space").
	await expect(phone.getByTestId('players-night-sky')).toBeVisible();
	await expect(setupSky).toHaveCount(0);

	// The day: a sun by default, rising on the left while the day's time is all to come.
	await bank.getByRole('button', { name: 'End night', exact: true }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	const day = page.getByTestId('pane-day');
	await expect(day).toBeVisible();
	// The day's counts sit above the pane's tabs (Trevor, 2026-11-17).
	const stCounts = page.getByTestId('day-counts');
	await expect(status).toContainText('Day 1');
	await expect(shown.getByRole('img')).toHaveAttribute(
		'aria-label',
		'Day timer: 100% of the day left'
	);
	await expect(phone.getByTestId('players-night-sky')).toHaveCount(0);
	// The same box as at night, so neither the row nor anything below it moves as the phase
	// changes.
	const sun = (await status.boundingBox())!;
	expect(Math.abs(sun.width - nightWidth)).toBeLessThanOrEqual(1);
	expect(Math.abs(sun.y - night.y)).toBeLessThanOrEqual(1);
	expect(Math.abs(sun.height - night.height)).toBeLessThanOrEqual(1);
	// The sun's sky spans most of the row (Trevor, 2026-10-27: "a sun that takes up 80% of the
	// width"), drawn as a slice of a circle.
	const sky = (await shown.getByRole('img').boundingBox())!;
	expect(sky.width).toBeGreaterThan(sun.width * 0.6);

	// A tap opens the day's counts, the Storyteller's own numbers (Trevor, 2026-10-27).
	await status.tap();
	const counts = phone.getByRole('dialog', { name: 'Day 1' });
	await expect(counts.getByTestId('players-alive')).toHaveAccessibleName(
		(await stCounts.getByTestId('alive-count').getAttribute('aria-label'))!
	);
	await expect(counts.getByTestId('players-votes-needed')).toHaveText(
		(await stCounts.getByTestId('votes-needed').textContent())!
	);
	await expect(counts.getByTestId('players-ghost-votes')).toHaveText(
		(await stCounts.getByTestId('ghost-votes').textContent())!
	);
	await expect(counts).toContainText('8 of 8 players alive');
	await counts.getByRole('button', { name: 'Close' }).tap();
	await expect(counts).toBeHidden();

	// The Storyteller starts it, and the sun sets off across the sky. 4:00 for 8 players, so 1% is 2.4s.
	await closePane(page);
	await (await openBoardTimer(page)).getByRole('button', { name: 'Start timer' }).tap();
	await page.keyboard.press('Escape');
	await expect(shown.getByRole('img')).toHaveAttribute(
		'aria-label',
		/^Day timer: (9\d)% of the day left$/,
		{ timeout: 10_000 }
	);

	// Always a sun (Trevor, 2026-10-29), its time beside it only while the Storyteller's switch,
	// off to start, is on (Trevor, 2026-12-23: "Time showing should be a storyteller toggle").
	await closePane(page);
	if (await paneIsSheet(page)) await expect(day).toBeHidden();
	const time = phone.getByTestId('players-time');
	await expect(time).toHaveCount(0);
	const box = (await status.boundingBox())!;
	const settings = await timerSettings(page);
	const show = settings.getByRole('checkbox', { name: 'Show the time to players' });
	await expect(show).not.toBeChecked();
	await settings.getByText('Show the time to players', { exact: true }).tap();
	await expect(time).toHaveText(/^3:\d\d$/);
	await expect(shown.getByRole('img')).toBeVisible();
	// It takes no more room on the phone.
	expect((await status.boundingBox())!.height).toBeCloseTo(box.height, 0);
	await settings.getByText('Show the time to players', { exact: true }).tap();
	await expect(time).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();

	// Back to town, confirmed: the rest of the day is Town, still saying which day; the day
	// timer stops and the players' sun has set (Trevor, 2026-10-27).
	// On the day timer, on the board as in the day (Trevor, 2026-11-01).
	const boardTimer = await timerControls(page);
	await boardTimer.getByRole('button', { name: 'Back to town' }).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Back to town?' });
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// The Storyteller's clock says Town too, as the players' phones do.
	await expect(boardTimer.getByRole('timer')).toHaveText('Town');
	await expect(page.getByRole('button', { name: 'Start timer' }).first()).toBeVisible();
	await expect(status).toHaveAttribute('data-phase', 'town');
	await expect(shown.getByRole('img')).toHaveAttribute(
		'aria-label',
		'Day timer: 0% of the day left'
	);
	await expect(status).toContainText('Town');
	await expect(status).toContainText('Day 1');

	// A reload keeps the day as it was: Town on the clock and on players' phones.
	await page.reload();
	const kept = await timerControls(page);
	await expect(kept.getByRole('timer')).toHaveText('Town');
	await expect(status).toHaveAttribute('data-phase', 'town');
	// Started again, the clock shows its time.
	await kept.getByRole('button', { name: 'Start timer' }).tap();
	await expect(kept.getByRole('timer')).toHaveText(/^3:\d\d$/);
	await phoneContext.close();
});

// Who has connected (Trevor, 2026-10-29: "The setup area in character selection should have
// the setup candle status ... In both views clicking the candle modal should show you which
// players have connected").
test('the candles beside Setup open who is connected, on phones and in character selection', async ({
	page,
	browser
}, testInfo) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	// count() doesn't wait, so the board's seats must be drawn first.
	await expect(page.getByRole('button', { name: /^Seat 1:/ })).toBeVisible();
	const seatCount = await page.getByRole('button', { name: /^Seat \d+:/ }).count();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);

	// On the phone: every seat, nobody sitting yet, and this phone in the room without a seat.
	await phone.getByRole('button', { name: 'Setup; see who is connected' }).tap();
	const list = phone.getByRole('dialog', { name: 'Who is connected' });
	await expect(list.getByTestId('connected-seat')).toHaveCount(seatCount);
	await expect(list.getByTestId('connected-seat').first()).toContainText('No device');
	await expect(list.getByTestId('connected-unseated')).toContainText('1');
	await phone.keyboard.press('Escape');
	await expect(list).toBeHidden();

	// In character selection's setup area, the same candles and the same list. Opened from the
	// menu, as the Storyteller does, so the room keeps sending the game to phones.
	await paneButton(page, 'Session', 'Character selection');
	await expect(page).toHaveURL(`${board}/setup`);
	const candles = page.getByTestId('setup-candles');
	await expect(candles.locator('.candle')).toHaveCount(seatCount);
	await expect(candles).toContainText('+1');
	await candles.getByRole('button', { name: 'Setup; see who is connected' }).tap();
	const stList = page.getByRole('dialog', { name: 'Who is connected' });
	await expect(stList.getByTestId('connected-seat')).toHaveCount(seatCount);
	await expect(stList.getByTestId('connected-unseated')).not.toContainText('None');
	await page.keyboard.press('Escape');

	// The player count seats the room at once (Trevor, 2026-11-16: "we shouldn't have to go to
	// arrange in order to update the grim to allow there to be more seats"): one more seat here
	// and on the phone, then back.
	const phoneSeats = async (count: number) => {
		await phone.getByRole('button', { name: 'Setup; see who is connected' }).tap();
		await expect(list.getByTestId('connected-seat')).toHaveCount(count);
		await phone.keyboard.press('Escape');
		await expect(list).toBeHidden();
	};
	await pickNumber(page, 'Players', seatCount + 1);
	await expect(candles.locator('.candle')).toHaveCount(seatCount + 1);
	await phoneSeats(seatCount + 1);
	await pickNumber(page, 'Players', seatCount);
	await expect(candles.locator('.candle')).toHaveCount(seatCount);
	await phoneSeats(seatCount);

	// The phone's screen locks: it stays in the +1, as it stays in Share's list (Trevor,
	// 2026-10-29), and the candles don't move.
	const before = await candles.locator('.candle').first().boundingBox();
	await phoneContext.close();
	// Long enough for the room to see the phone go and tell the Storyteller.
	await page.waitForTimeout(2000);
	await expect(candles).toContainText('+1');
	expect(await candles.locator('.candle').first().boundingBox()).toEqual(before);
});
