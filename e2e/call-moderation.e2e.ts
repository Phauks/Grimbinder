import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { openTab } from './tabs.ts';
import { closePane, openPane, openPlayerSheet, openPlayers } from './players.ts';

// The Storyteller's moderation in the online play call (Trevor, 2026-12-17: mockups OK'd,
// "Seems fine"; camera reports go to the Storyteller only). The room holds and enforces each
// switch with no SFU, which CI has none of; the call itself was tested in Cloudflare (PR #1675).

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

async function joinAs(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string,
	before?: (phone: Page) => Promise<void>
) {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await before?.(phone);
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	return phone;
}

/**
 * Sends the room what `phone` would when its owner reports a camera: CI has no faces to flag, so
 * the flag itself is tested in features/voice/moderation/ReportCameraButton.svelte.test.ts.
 */
async function withReports(phone: Page) {
	let send: ((message: string) => void) | undefined;
	let names: Record<string, string> = {};
	await phone.routeWebSocket(/\/api\/room\//, (ws) => {
		const room = ws.connectToServer();
		send = (message) => room.send(message);
		room.onMessage((raw) => {
			const message = JSON.parse(String(raw)) as { type?: string; names?: Record<string, string> };
			if (message.type === 'voice-view' && message.names) names = message.names;
			ws.send(raw);
		});
	});
	return async (name: string) => {
		const idOf = () => Object.keys(names).find((id) => names[id] === name);
		await expect.poll(idOf).toBeTruthy();
		send!(JSON.stringify({ type: 'voice-camera-report', member: idOf() }));
	};
}

// In the game (Trevor, 2026-12-18: "Are these still not in? ... continue"): the Storyteller's ⋯
// on a player's row in Players, their reported camera judged there, and 'Removed from the call' at the
// foot of Players. The player's screen says what was done to them.
test("in the game, the Storyteller moderates from Players; a reported camera waits on the player's row", async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page);
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	const alex = await joinAs(browser, testInfo, code, 'Alex');
	let report!: (name: string) => Promise<void>;
	await joinAs(browser, testInfo, code, 'Bea', async (phone) => {
		report = await withReports(phone);
	});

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
	await page.getByRole('menuitem', { name: 'Unmute' }).tap();
	await expect(alex.getByText('The Storyteller unmuted you')).toBeVisible();

	// Bea reports Alex's camera: it waits on Alex's row for the Storyteller, never saying who
	// sent it.
	await report('Alex');
	const players = await openPlayers(page);
	const alexRow = players.getByTestId('room-player').filter({ hasText: 'Alex' });
	await expect(alexRow.getByTestId('room-player-waiting')).toHaveText('1');
	sheet = await openPlayerSheet(page, 'Alex');
	const reported = sheet.getByTestId('camera-report');
	await expect(reported).toContainText('Reported by 1 player');
	await expect(sheet).not.toContainText('Bea');
	await reported.tap();
	const opened = page.getByRole('dialog', { name: 'Reported camera' });
	await opened.getByRole('button', { name: 'Turn off camera' }).tap();
	await expect(opened).toBeHidden();
	await expect(sheet.getByTestId('camera-report')).toHaveCount(0);
	await expect(alexRow.getByTestId('room-player-waiting')).toHaveCount(0);
	await expect(alex.getByText('The Storyteller turned off your camera')).toBeVisible();

	// Out of the call: a section at the foot of Players, Let back in empties it. Alex, with the
	// faces beside the board, reads why there are none.
	await openTab(alex, 'Call');
	await alex.getByTestId('call-view').getByText('Beside the board', { exact: true }).tap();
	await openTab(alex, 'Grim');
	await expect(alex.getByTestId('call-beside')).toBeVisible();
	await sheet.getByRole('button', { name: 'Alex in the call' }).tap();
	await page.getByRole('menuitem', { name: 'Remove from the call' }).tap();
	const out = players.getByTestId('call-out-list');
	await expect(out).toContainText('Alex');
	await expect(alex.getByTestId('call-removed')).toHaveText(
		'The Storyteller removed you from the call'
	);
	await page.screenshot({ path: `test-results/call-out-${testInfo.project.name}.png` });
	await out.getByRole('button', { name: 'Let Alex back in' }).tap();
	await expect(out).toHaveCount(0);
	await expect(alex.getByTestId('call-removed')).toHaveCount(0);
});
