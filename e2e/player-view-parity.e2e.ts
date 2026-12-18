import { paneDay, closePane, paneIsSheet } from './players.ts';
import { walkThrough } from './night-step.ts';
import { expect, test, type Locator } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { openBoardTheme } from './theme.ts';

// The Storyteller's player view shows what phones show (Trevor, 2026-10-27: "storyteller view
// of player view is incorrect and does not include everything. Design it so that these
// additions move in automatically! (Ie, stage tracker and timer)"), with or without a room.

test("the Storyteller's player view has the players' status row and day timer", async ({
	page
}) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	const script = page.getByRole('dialog', { name: 'Trouble Brewing' });
	const status = script.getByTestId('players-status');
	// Setup, over the tabs as on /play.
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	await expect(status).toHaveText('Setup');
	const statusBox = (await status.boundingBox())!;
	const tabsBox = (await script.getByRole('tablist').boundingBox())!;
	expect(statusBox.y + statusBox.height).toBeLessThanOrEqual(tabsBox.y + 1);
	// On a wide, short window the whole town fits under the tabs, with no scrolling to reach
	// its bottom seats (Trevor, 2026-10-27: cut off on a desktop window).
	const device = page.viewportSize()!;
	await page.setViewportSize({ width: 1600, height: 820 });
	await script.getByRole('tab', { name: 'Grim' }).tap();
	await expect(async () => {
		const town = (await script.getByTestId('player-grim').boundingBox())!;
		const scroll = (await script.getByTestId('script-scroll').boundingBox())!;
		expect(town.y + town.height).toBeLessThanOrEqual(scroll.y + scroll.height + 1);
	}).toPass();
	await script.getByRole('tab', { name: 'Script' }).tap();
	await page.setViewportSize(device);
	await page.keyboard.press('Escape');
	await expect(script).toBeHidden();

	// One character, so the bank offers Start game.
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

	// The day, with the players' sun.
	await bank.getByRole('button', { name: 'End night', exact: true }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	const day = page.getByTestId('pane-day');
	await expect(day).toBeVisible();
	await closePane(page);
	if (await paneIsSheet(page)) await expect(day).toBeHidden();

	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	await expect(status).toContainText('Day 1');
	await expect(script.getByTestId('players-timer').getByRole('img')).toBeVisible();
	// No Traveller yet, so the day's counts say nothing about exiles.
	await status.tap();
	const counts = page.getByTestId('players-counts');
	await expect(counts.getByTestId('players-votes-needed')).toBeVisible();
	await expect(counts.getByTestId('players-exile-needed')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(counts).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(script).toBeHidden();

	// A Traveller sits down: the counts add the players needed to exile one (Trevor,
	// 2026-10-28), half of all 8 players, alive or dead (wiki Glossary, "Exile" and "Player").
	await page.getByRole('button', { name: /^Seat 2:/ }).tap();
	await seat.getByRole('button', { name: 'Choose character' }).first().tap();
	const pick = page.getByRole('dialog', { name: 'Character for Seat 2' });
	await pick.getByRole('searchbox').fill('Scapegoat');
	await pick.getByRole('button', { name: /^Scapegoat/ }).tap();
	await page
		.getByRole('dialog', { name: 'Alignment' })
		.getByRole('button', { name: 'Decide later' })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seat).toBeHidden();
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	await status.tap();
	await expect(counts.getByTestId('players-exile-needed')).toHaveText('4');
	await expect(counts).toContainText('4 players must support an exile (8 players, alive or dead)');
	await page.keyboard.press('Escape');
	await expect(counts).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(script).toBeHidden();

	// The Storyteller's gold votes badge holds both numbers, so the row keeps five cells
	// (Trevor, 2026-10-28, option A).
	await paneDay(page);
	await expect(day).toBeVisible();
	// Above the pane's tabs (Trevor, 2026-11-17), so every tab shows it.
	const votes = page.getByTestId('votes-needed');
	await expect(votes.getByTestId('exile-needed')).toHaveText('44');
	await expect(votes).toHaveAccessibleName(/4 players must support an exile/);
	const row = (await votes.locator('..').boundingBox())!;
	const badge = (await votes.boundingBox())!;
	expect(badge.x + badge.width).toBeLessThanOrEqual(row.x + row.width + 1);
	expect(await votes.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
	// Its window lists both, each in its badge with a short line (Trevor, 2026-11-01, option A).
	await votes.tap();
	const lines = page.getByTestId('count-votes');
	await expect(lines).toHaveText(/4\s*On the block · 8 alive\s*4\s*Exile · 8 players/);
	await page
		.getByRole('dialog', { name: 'Votes needed' })
		.getByRole('button', { name: 'Close' })
		.tap();
	await expect(lines).toBeHidden();
	await closePane(page);
	if (await paneIsSheet(page)) await expect(day).toBeHidden();

	// The grim cover's Player view is the same view.
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await cover.getByRole('button', { name: 'Player view' }).tap();
	const view = page.getByTestId('cover-player-view');
	await expect(view.getByTestId('players-status')).toContainText('Day 1');
	await expect(view.getByTestId('players-timer').getByRole('img')).toBeVisible();
});

/** Every button on the player screen's title line and in its Grim tab's corner, by name. */
async function playerScreenButtons(screen: Locator, titleLine: Locator) {
	const names = (buttons: Locator) =>
		buttons.evaluateAll((all) =>
			all
				.map((b) => b.getAttribute('data-testid') ?? b.getAttribute('aria-label') ?? b.textContent)
				.map((n) => (n ?? '').trim())
				.sort()
		);
	const title = await names(titleLine.getByRole('button'));
	await screen.getByRole('tab', { name: 'Grim' }).tap();
	const corner = screen.getByTestId('full-screen-corner');
	await expect(corner.getByRole('button', { name: 'Full screen' })).toBeVisible();
	const grim = await names(corner.getByRole('button'));
	const tabs = await names(screen.getByRole('tab'));
	await screen.getByRole('tab', { name: 'Script' }).tap();
	return { title, grim, tabs };
}

// The two sides are one screen (Trevor, 2026-10-28: "It should be the same feature!!!!"): a
// button a phone in the room has on its title line or its Grim tab, the Storyteller's view has
// too (Messages and Full screen were missing).
test("the Storyteller's player view has every button a phone in the room has", async ({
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
	await expect(page.getByTestId('cover-button')).toBeVisible();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone.getByTestId('message-button')).toBeEnabled();
	await expect(phone.getByRole('tab', { name: 'Grim' })).toBeVisible();
	const phoneButtons = await playerScreenButtons(
		phone.locator('main'),
		phone.getByTestId('page-actions')
	);

	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const script = page.getByRole('dialog', { name: 'Trouble Brewing' });
	const boardButtons = await playerScreenButtons(script, script.getByTestId('dialog-head-actions'));
	// Only a phone has Chat as a tab: the Storyteller's chat is in their pane (PlayerScreen).
	expect(boardButtons).toEqual({
		...phoneButtons,
		tabs: phoneButtons.tabs.filter((tab) => tab !== 'Chat')
	});

	// The status row sits as far under the byline as the screen's side margin, on both
	// (Trevor, 2026-10-28: "Increase space after author name to status bar").
	for (const [screen, side] of [
		[phone.locator('main'), phone.locator('main')],
		[script, script]
	] as const) {
		const row = (await screen.getByTestId('player-status-row').boundingBox())!;
		const byline = (await screen.getByTestId('script-byline').first().boundingBox())!;
		const edge = (await side.boundingBox())!;
		expect(Math.abs(row.y - (byline.y + byline.height) - (row.x - edge.x))).toBeLessThan(3);
	}

	// The Storyteller's copy of the message sheet sends nothing: no player of the room is behind it.
	await script.getByTestId('message-button').tap();
	const sheet = page.getByRole('dialog', { name: 'Message the Storyteller' });
	await sheet.getByRole('textbox', { name: 'Message' }).fill('Hello');
	await expect(sheet.getByRole('button', { name: 'Send' })).toBeDisabled();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// Full screen fills the screen from the Storyteller's view as it does on the phone.
	await script.getByRole('tab', { name: 'Grim' }).tap();
	await script.getByRole('button', { name: 'Full screen' }).tap();
	const stage = script.locator('[data-filled]');
	await expect(stage).toBeVisible();
	const filled = (await stage.boundingBox())!;
	const viewport = page.viewportSize()!;
	expect(filled.width).toBeGreaterThanOrEqual(viewport.width - 1);
	expect(filled.height).toBeGreaterThanOrEqual(viewport.height - 1);
	await phoneContext.close();
});

/** The Grim tab as drawn: its corner's buttons (and whether each is on) and its seats' places. */
async function grimLayout(screen: Locator) {
	await screen.getByRole('tab', { name: 'Grim' }).tap();
	const town = screen.getByTestId('player-grim');
	await expect(town.getByTestId('grim-seat')).toHaveCount(8);
	const buttons = await screen
		.getByTestId('full-screen-corner')
		.getByRole('button')
		.evaluateAll((all) =>
			all.map((b) => `${b.getAttribute('aria-label')}:${(b as HTMLButtonElement).disabled}`)
		);
	// Each seat's place in the town, once the town has settled to the room left above the tab
	// bar (fitAboveBar measures again a frame after the tab opens).
	const placesNow = () =>
		town.evaluate(
			(root) =>
				new Promise<number[][]>((resolve) =>
					requestAnimationFrame(() =>
						requestAnimationFrame(() => {
							const box = root.getBoundingClientRect();
							resolve(
								[...root.querySelectorAll('[data-testid="grim-seat"]')].map((s) => {
									const r = s.getBoundingClientRect();
									return [
										Math.round(((r.x + r.width / 2 - box.x) / box.width) * 100),
										Math.round(((r.y + r.height / 2 - box.y) / box.height) * 100)
									];
								})
							);
						})
					)
				)
		);
	let places: number[][] = [];
	await expect(async () => {
		places = await placesNow();
		expect(await placesNow()).toEqual(places);
	}).toPass();
	// How each part of the tab is painted, so a style one way in alone (a fill, a ring, a
	// filter) shows as a difference (Trevor, 2026-10-31: boxes over the seats from the cover).
	const styles = await town.evaluate((root) =>
		[root, ...root.querySelectorAll('*')].map((e) => {
			const s = getComputedStyle(e);
			return [
				e.tagName,
				s.backgroundColor,
				s.backgroundImage,
				s.outlineStyle,
				s.filter,
				s.backdropFilter,
				s.opacity
			].join(' ');
		})
	);
	await screen.getByRole('tab', { name: 'Script' }).tap();
	return { buttons, places, styles };
}

// Every way the Storyteller opens the players' screen shows the same one (Trevor, 2026-10-31:
// "going into player view from the grim cover screen looks different than if you go into it
// from the normal grim screen").
test("the grim cover's Player view is the board's Script, seat for seat", async ({ page }) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	// Over a background, where the toolbar's buttons get a backing that the cover, a dialog
	// inside the toolbar, passed on to every seat (Trevor, 2026-10-31).
	const settings = await openBoardTheme(page, 'Background');
	await settings
		.getByRole('group', { name: 'Background', exact: true })
		.getByRole('button', { name: 'Felt', exact: true })
		.tap();
	await closePane(page);
	await expect(page.getByTestId('board-background')).toHaveAttribute('data-preset', 'felt');

	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const script = page.getByRole('dialog', { name: 'Trouble Brewing' });
	const fromBoard = await playerScreenButtons(script, script.getByTestId('dialog-head-actions'));
	const boardGrim = await grimLayout(script);
	await page.keyboard.press('Escape');
	await expect(script).toBeHidden();

	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await cover.getByRole('button', { name: 'Player view' }).tap();
	const view = page.getByRole('dialog', { name: 'Trouble Brewing' });
	await expect(view.getByTestId('cover-player-view')).toBeVisible();
	expect(await playerScreenButtons(view, view.getByTestId('dialog-head-actions'))).toEqual(
		fromBoard
	);
	expect(await grimLayout(view)).toEqual(boardGrim);
});
