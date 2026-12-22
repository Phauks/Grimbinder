import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { closePane, openPane, openPlayerSheet, openPlayers } from './players.ts';

// The Storyteller's moderation in the online play call (Trevor, 2026-12-17: mockups OK'd,
// "Seems fine"; camera reports go to the Storyteller only). The controls are the real ones
// (src/lib/features/voice/moderation/) on the call's test bench until the Rooms pane and camera
// tiles are built. The room holds and enforces each switch with no SFU, which CI has none of;
// the call itself was tested in Cloudflare (PR #1675).

async function hostRoom(page: Page): Promise<string> {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	return (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
}

async function joinAs(browser: Browser, testInfo: TestInfo, code: string, name: string) {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	return phone;
}

/** Opens the call's bench in this room: as the Storyteller on the device that hosts it. */
async function openCall(page: Page, code: string) {
	await page.goto('/spikes/voice');
	await page.getByRole('textbox', { name: 'Room code' }).fill(code);
	await page.getByRole('button', { name: 'Connect', exact: true }).tap();
	return page.getByTestId('voice-moderation');
}

test('the Storyteller mutes, takes out and lets back in; a reported camera reaches only them', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page);
	const alex = await joinAs(browser, testInfo, code, 'Alex');
	const bea = await joinAs(browser, testInfo, code, 'Bea');

	const storyteller = await openCall(page, code);
	const alexCall = await openCall(alex, code);
	const beaCall = await openCall(bea, code);
	const alexRow = storyteller
		.getByTestId('call-people')
		.locator('li[data-member]')
		.filter({ hasText: 'Alex' });
	await expect(alexRow).toBeVisible();
	await expect(alexCall.getByTestId('voice-moderated')).toHaveText('None');

	// Mute: the Storyteller's ⋯ beside the person, a crossed mic beside their name, and the
	// player told in a toast.
	await alexRow.getByTestId('call-moderation-menu').tap();
	await page.getByRole('menuitem', { name: 'Mute' }).tap();
	await expect(alexRow.getByTestId('call-mark-muted')).toBeVisible();
	await expect(alex.getByText('The Storyteller muted you')).toBeVisible();
	await expect(alexCall.getByTestId('voice-moderated')).toHaveText('muted');
	await alexRow.getByTestId('call-moderation-menu').tap();
	await page.getByRole('menuitem', { name: 'Unmute' }).tap();
	await expect(alexRow.getByTestId('call-mark-muted')).toHaveCount(0);
	await expect(alex.getByText('The Storyteller unmuted you')).toBeVisible();

	// A camera report: asked first, then the flag stays pressed; the Storyteller sees a count,
	// never who sent it.
	const report = beaCall
		.locator('li[data-member]')
		.filter({ hasText: 'Alex' })
		.getByTestId('report-camera');
	await expect(report).toHaveAccessibleName("Report Alex's camera");
	await report.tap();
	const ask = bea.getByRole('alertdialog', { name: 'Report this camera?' });
	await expect(ask).toContainText('never told who reported it');
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(report).toBeDisabled();
	await expect(report).toHaveAccessibleName("You reported Alex's camera");
	const reports = storyteller.getByTestId('camera-reports');
	const item = reports.getByTestId('camera-report');
	await expect(item).toHaveCount(1);
	await expect(item).toContainText('Alex');
	await expect(item).toContainText('Reported by 1 player');
	await expect(reports).not.toContainText('Bea');
	await expect(alexCall).not.toContainText('Reported');

	// Opened, the Storyteller turns the camera off: the report is settled, Alex is told.
	await item.tap();
	const opened = page.getByRole('dialog', { name: 'Reported camera' });
	await expect(opened.getByTestId('camera-report-opened')).toContainText('Alex');
	await page.screenshot({ path: `test-results/camera-report-${testInfo.project.name}.png` });
	await opened.getByRole('button', { name: 'Turn off camera' }).tap();
	await expect(opened).toBeHidden();
	await expect(storyteller.getByTestId('camera-reports')).toHaveCount(0);
	await expect(alexRow.getByTestId('call-mark-camera-off')).toBeVisible();
	await expect(alex.getByText('The Storyteller turned off your camera')).toBeVisible();

	// Out of the call: off the list into "Out of the call", the player's call gone with a line
	// saying why, and no flag to report anyone with.
	await alexRow.getByTestId('call-moderation-menu').tap();
	await page.getByRole('menuitem', { name: 'Take out of the call' }).tap();
	const out = storyteller.getByTestId('call-out-list');
	await expect(out.locator('li[data-member]')).toContainText('Alex');
	await expect(alexRow).toHaveCount(0);
	await expect(alexCall.getByTestId('call-removed')).toHaveText(
		'The Storyteller took you out of the call'
	);
	await expect(alexCall.getByTestId('report-camera')).toHaveCount(0);
	await alex.screenshot({ path: `test-results/call-removed-${testInfo.project.name}.png` });

	await out.getByRole('button', { name: 'Let Alex back in' }).tap();
	await expect(out.locator('li[data-member]')).toHaveCount(0);
	await expect(alexRow).toBeVisible();
	await expect(alexCall.getByTestId('call-removed')).toHaveCount(0);
});

// In the game (Trevor, 2026-12-18: "Are these still not in? ... continue"): the Storyteller's ⋯
// on a player's row in Players, their reported camera judged there, and "Out of the call" at the
// foot of Players. The player's screen says what was done to them.
test("in the game, the Storyteller moderates from Players; a reported camera waits on the player's row", async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page);
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	const alex = await joinAs(browser, testInfo, code, 'Alex');
	const bea = await joinAs(browser, testInfo, code, 'Bea');

	// The call starts from the pane's Call view; with no SFU in CI it is on, though not set up.
	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
	await closePane(page);

	// Mute from Alex's row: Alex is told.
	let sheet = await openPlayerSheet(page, 'Alex');
	await sheet.getByRole('button', { name: 'Alex in the call' }).tap();
	await page.getByRole('menuitem', { name: 'Mute' }).tap();
	await expect(alex.getByText('The Storyteller muted you')).toBeVisible();
	await sheet.getByRole('button', { name: 'Alex in the call' }).tap();
	await expect(page.getByRole('menuitem', { name: 'Unmute' })).toBeVisible();
	await page.keyboard.press('Escape');

	// Bea reports Alex's camera (from the call's bench, as CI has no faces to flag): it waits on
	// Alex's row for the Storyteller, never saying who sent it.
	const beaCall = await openCall(bea, code);
	await beaCall
		.locator('li[data-member]')
		.filter({ hasText: 'Alex' })
		.getByTestId('report-camera')
		.tap();
	await bea
		.getByRole('alertdialog', { name: 'Report this camera?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	const players = await openPlayers(page);
	const alexRow = players.getByTestId('room-player').filter({ hasText: 'Alex' });
	await expect(alexRow.getByTestId('room-player-waiting')).toHaveText('1');
	sheet = await openPlayerSheet(page, 'Alex');
	const report = sheet.getByTestId('camera-report');
	await expect(report).toContainText('Reported by 1 player');
	await expect(sheet).not.toContainText('Bea');
	await report.tap();
	const opened = page.getByRole('dialog', { name: 'Reported camera' });
	await opened.getByRole('button', { name: 'Turn off camera' }).tap();
	await expect(opened).toBeHidden();
	await expect(sheet.getByTestId('camera-report')).toHaveCount(0);
	await expect(alexRow.getByTestId('room-player-waiting')).toHaveCount(0);
	await expect(alex.getByText('The Storyteller turned off your camera')).toBeVisible();

	// Out of the call: a section at the foot of Players, Let back in empties it.
	await sheet.getByRole('button', { name: 'Alex in the call' }).tap();
	await page.getByRole('menuitem', { name: 'Take out of the call' }).tap();
	const out = players.getByTestId('call-out-list');
	await expect(out).toContainText('Alex');
	await page.screenshot({ path: `test-results/call-out-${testInfo.project.name}.png` });
	await out.getByRole('button', { name: 'Let Alex back in' }).tap();
	await expect(out).toHaveCount(0);
});
