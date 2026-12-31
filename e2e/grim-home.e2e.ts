import { openTab } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { walkName, walkNext, walkThrough } from './night-step.ts';
import { pickNumber } from './number-select.ts';
import { tapStartGame } from './start-game.ts';
import { openPane, paneBar, paneIsSheet, storytellerPane } from './players.ts';
import { openBoardTheme } from './theme.ts';

// The grim as the home screen (Trevor, 2026-11-16: "make the grim the home screen"): the Day
// and the Night are tabs of the Storyteller's pane, with Notes and Players. Beside the board
// it always shows, so the board never changes size; on a phone one button opens it as a sheet
// named Game.

async function newGame(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await pickNumber(page, 'Players', 7);
	await toBoard(page);
	await expect(page.getByTestId('cover-button')).toBeVisible();
}

/** An Outlaw in Seat 1, then Start game: the first night's walk-through starts at Dusk. */
async function firstNight(page: Page) {
	const seatSheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await page.locator('[data-testid="seat"][aria-label^="Seat 1:"]').tap();
	await seatSheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: /^Outlaw(, Recommended)?$/ })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seatSheet).toBeHidden();
	await tapStartGame(
		page,
		page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: 'Start game', exact: true })
	);
	await expect(endNight(page)).toBeVisible();
}

const endNight = (page: Page) =>
	page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'End night', exact: true });

test('the Day, the Night, Notes and Players are one pane: beside the board, or over it from the bar on a phone', async ({
	page
}) => {
	await newGame(page);
	const sheet = await paneIsSheet(page);
	// No Day button: the Day is the pane's.
	await expect(page.getByRole('button', { name: 'Day', exact: true })).toHaveCount(0);
	const bar = paneBar(page);
	if (sheet) {
		// A phone opens on the board, Grim chosen in the bar along the bottom (Trevor,
		// 2026-12-17, "B Bottom tabs").
		await expect(storytellerPane(page)).toBeHidden();
		await expect(bar.getByRole('tab', { name: 'Grim', exact: true })).toHaveAttribute(
			'aria-selected',
			'true'
		);
	} else {
		// Always shown, so there is no bar to open it.
		await expect(storytellerPane(page)).toBeVisible();
		await expect(bar).toHaveCount(0);
	}
	// Game holds the Day and Night, Players the players and the notes (Trevor, 2026-11-18). On a
	// phone the bar names them, after Grim.
	const pane = await openPane(page);
	// Beside the board one rail holds every view (Trevor, 2026-12-22, "A: one side rail").
	const rail = (sheet ? bar : pane).getByRole('tablist', { name: 'Game', exact: true });
	for (const tab of sheet ? ['Grim', 'Game', 'Players', 'More'] : ['Day', 'Players', 'Session'])
		await expect(rail.getByRole('tab', { name: new RegExp(`^${tab}`) })).toBeVisible();
	await expect(pane.getByRole('tablist')).toHaveCount(1);
	for (const tab of ['Day', 'Night'])
		await expect(pane.getByRole('tab', { name: tab, exact: true })).toBeVisible();
	// Before the first night, the Day tab is open, with no second timer (the board's is the one).
	await expect(pane.getByTestId('pane-day')).toBeVisible();
	await expect(pane.getByTestId('day-timer')).toHaveCount(0);
	// The day's counts head the pane on every view (Trevor, 2026-11-20: "they should be on every
	// screen on the top"), above its tabs; small on a phone (Trevor, 2026-11-19, "B Header,
	// compact").
	const counts = pane.getByTestId('day-counts');
	const views = pane.getByRole('tablist');
	await expect(counts).toBeVisible();
	await expect(pane.getByTestId('pane-day').getByTestId('day-counts')).toHaveCount(0);
	expect((await counts.boundingBox())!.y).toBeLessThan((await views.boundingBox())!.y);

	// The Night tab lists a night's steps, under the switch that picks the night. The counts and
	// the tabs stay put.
	const tabsAt = (await views.boundingBox())!.y;
	await pane.getByRole('tab', { name: /^Night/ }).tap();
	expect((await views.boundingBox())!.y).toBeCloseTo(tabsAt, 0);
	const night = pane.getByTestId('pane-night');
	await expect(night.getByRole('radio', { name: 'First night' })).toBeChecked();
	await expect(night.getByRole('radio', { name: 'Other nights' })).not.toBeChecked();
	await expect(counts).toBeVisible();
	// And on another subject's view.
	await openPane(page, 'Seats');
	await expect(counts).toBeVisible();
	expect((await views.boundingBox())!.y).toBeCloseTo(tabsAt, 0);
	if (sheet) {
		// Grim goes back to the board, which kept its place under the pane.
		await openTab(bar, 'Grim');
		await expect(storytellerPane(page)).toBeHidden();
	}
});

test('on a laptop one rail down the side of the pane opens any view with one tap', async ({
	page
}) => {
	// Trevor, 2026-12-22: "A: one side rail", in place of two rows of tabs.
	await page.setViewportSize({ width: 1280, height: 720 });
	await newGame(page);
	const pane = storytellerPane(page);
	const rail = pane.getByRole('tablist', { name: 'Game', exact: true });
	await expect(rail).toHaveAttribute('aria-orientation', 'vertical');
	await expect(rail.getByRole('tab', { name: 'Day', exact: true })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	for (const [name, id] of [
		['Theme', 'pane-theme'],
		['Script', 'pane-script'],
		['Notes', 'game-notes'],
		['Night', 'pane-night']
	]) {
		await rail.getByRole('tab', { name, exact: true }).tap();
		await expect(pane.getByTestId(id)).toBeVisible();
		// The view sits beside the rail, down the pane's outer edge, which stays put.
		const at = (await rail.getByRole('tab', { name: 'Votes', exact: true }).boundingBox())!;
		const view = (await pane.getByTestId(id).boundingBox())!;
		expect(view.x + view.width).toBeLessThanOrEqual(at.x + 1);
	}
	// Every view is on it, a whole tap target each. With the Transcript and Rulings (Trevor,
	// 2026-12-23) there are sixteen, which fit from 768 high, a tablet on its side; on a shorter
	// laptop the rail scrolls to the last ones, and shows that there is more (board-pane.e2e.ts).
	await page.setViewportSize({ width: 1280, height: 768 });
	const tabs = await rail.getByRole('tab').all();
	expect(tabs).toHaveLength(16);
	for (const tab of tabs) {
		await expect(tab).toBeInViewport({ ratio: 1 });
		expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	}
	// A tablet on its side has room for a whole view beside the rail.
	await page.setViewportSize({ width: 1024, height: 768 });
	expect((await pane.getByTestId('pane-night').boundingBox())!.width).toBeGreaterThanOrEqual(320);
	await expect(rail.getByRole('tab', { name: 'Session', exact: true })).toBeInViewport({
		ratio: 1
	});
	// The arrow keys walk it, as every row of tabs.
	await rail.getByRole('tab', { name: 'Night', exact: true }).press('ArrowDown');
	await expect(rail.getByRole('tab', { name: 'Votes', exact: true })).toBeFocused();
});

test("tonight's checklist is the pane's Night tab, and a phone has the strip", async ({ page }) => {
	await newGame(page);
	await firstNight(page);
	await expect(walkThrough(page)).toBeVisible();
	// Beside the board there is no strip: the pane has tonight's checklist (Trevor, 2026-12-22).
	// With no characters nobody wakes, so there is nothing on it, and no count.
	if (!(await paneIsSheet(page))) {
		await expect(page.getByTestId('night-strip')).toHaveCount(0);
		const list = storytellerPane(page).getByRole('region', { name: 'First night' });
		await expect(list).toContainText('No steps');
		await expect(list.getByTestId('step-progress')).toBeHidden();
		await expect(list.getByRole('button', { name: 'End night' })).toBeVisible();
		return;
	}
	await expect(walkName(page)).toHaveText('Dusk');
	await walkNext(page).tap();
	await expect(walkName(page)).not.toHaveText('Dusk');
});

test('starting the timer at night asks to start the day', async ({ page }) => {
	await newGame(page);
	await firstNight(page);

	const board = page.locator('.toolbar-timer').getByTestId('day-timer');
	await board.getByRole('button', { name: /Open controls$/ }).tap();
	await page
		.getByRole('dialog', { name: 'Day timer' })
		.getByRole('button', { name: 'Start timer' })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the day?' });
	await expect(ask).toBeVisible();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(ask).toBeHidden();
	// The night is over: the bank's button is Execution again.
	await expect(endNight(page)).toHaveCount(0);
});

// Trevor (2026-11-16): "for characters like virgin ... should we just show the reminder tokens
// now instead, and revise this so it is more unified with how we treat things at night?"; and
// "allow dragging a reminder token from the right side ... just move the one they drag".
test("a day row lists its character's reminder tokens to place, move or drag, as at night", async ({
	page
}) => {
	await newGame(page);
	const seatSheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await page.locator('[data-testid="seat"][aria-label^="Seat 2:"]').tap();
	await seatSheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 2' })
		.getByRole('button', { name: /^Newlywed(, Recommended)?$/ })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seatSheet).toBeHidden();

	const pane = await openPane(page, 'Day');
	const row = pane.locator('li[data-character="newlywed"]').getByTestId('day-tokens');
	await expect(row).toContainText('Not placed');
	const seat = (n: number) => page.locator(`[data-testid="seat"][aria-label^="Seat ${n}:"]`);
	if (await paneIsSheet(page)) {
		// Place puts the token in hand: the phone's sheet closes so a seat can be tapped.
		await row.getByRole('button', { name: 'Place', exact: true }).tap();
		await expect(pane).toBeHidden();
		await seat(3).tap();
	} else {
		// Beside the board, the token itself drags onto a seat.
		const token = row.getByRole('button', { name: 'No Ability token' });
		await token.scrollIntoViewIfNeeded();
		const from = (await token.boundingBox())!;
		const to = (await seat(3).boundingBox())!;
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
		await page.mouse.up();
	}
	await expect(seat(3)).toHaveAttribute('aria-label', /1 reminder/);
});

// Trevor, 2026-11-19: "once i start scrolling, background changes". A heading pinned in the
// pane beside the board is filled with the pane's own colour, not the page's darker backdrop.
test("a heading pinned as the pane scrolls keeps the pane's own background", async ({ page }) => {
	await newGame(page);
	test.skip(await paneIsSheet(page), 'A phone shows the pane as a sheet, filled as a sheet is.');
	// A short landscape screen, so the pane is beside the board and its Script scrolls.
	await page.setViewportSize({ width: 1280, height: 520 });
	const pane = await openPane(page, 'Script');
	const heading = pane
		.locator('.collapsible > .head')
		.filter({ hasText: 'Win Conditions' })
		.first();
	await expect(heading).toBeVisible();
	await heading.evaluate((head) => {
		for (let box = head.parentElement; box; box = box.parentElement) {
			if (box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY === 'auto') {
				// Past the heading, with its section still in view.
				box.scrollTop = head.getBoundingClientRect().bottom - box.getBoundingClientRect().top;
				return;
			}
		}
	});
	await expect(heading).toHaveAttribute('data-stuck', '');
	// The page the heading sits on is drawn behind the pane's views (ui/layout/book.css).
	const paneColour = await heading.evaluate(
		(head) => getComputedStyle(head.closest('.subject-pane')!, '::after').backgroundColor
	);
	expect(paneColour).not.toBe('rgba(0, 0, 0, 0)');
	await expect(heading).toHaveCSS('background-color', paneColour);
	await expect(heading).toHaveCSS('background-image', 'none');
});

test.describe('on a wide screen', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	// Trevor (2026-11-19): "fix different scrollbars in theme section". Only the view scrolls,
	// never the pane around it, so there is one scrollbar, at the screen's edge.
	test('a long Theme band scrolls inside its view, never the whole pane', async ({ page }) => {
		await newGame(page);
		const panel = await openBoardTheme(page, 'Board');
		await expect(
			panel.getByRole('checkbox', { name: 'Vignette', includeHidden: true })
		).toBeAttached();
		const overflow = (testId: string) =>
			page.getByTestId(testId).evaluate((el) => el.scrollHeight - el.clientHeight);
		expect(await overflow('pane-theme')).toBeGreaterThan(0);
		expect(await overflow('beside-pane')).toBeLessThanOrEqual(1);
	});
});

// Trevor (2026-11-19): a token in the pane's choices, tapped again while it is in hand, is put
// down.
test('a pane reminder tapped again is put down', async ({ page }) => {
	await newGame(page);
	const seatSheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await page.locator('[data-testid="seat"][aria-label^="Seat 2:"]').tap();
	await seatSheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 2' })
		.getByRole('button', { name: /^Newlywed(, Recommended)?$/ })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seatSheet).toBeHidden();

	const inHand = page.getByTestId('reminder-in-hand');
	const pane = await openPane(page, 'Day');
	const row = pane.locator('li[data-character="newlywed"]').getByTestId('day-tokens');
	const place = row.getByRole('button', { name: 'Place', exact: true });
	await place.tap();
	await expect(inHand).toBeVisible();
	// A phone's sheet closes so a seat can be tapped; beside the board the row stays.
	if (await paneIsSheet(page)) return;
	await place.tap();
	await expect(inHand).toBeHidden();
	const token = row.getByRole('button', { name: 'No Ability token' });
	await token.tap();
	await expect(inHand).toBeVisible();
	await token.tap();
	await expect(inHand).toBeHidden();
});
