import { APP_NAME } from '../src/lib/core/brand.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The Storyteller's pane, "Game": the Day, the Night, Notes and Players (plan M86; the grim as
 * the home screen, Trevor 2026-11-16). Always beside the board where the screen has room (under
 * it on an upright tablet), over the board on a phone, opened from the bar along the bottom
 * (Trevor, 2026-12-17, "B Bottom tabs").
 */
export function storytellerPane(page: Page): Locator {
	// Over the board, by its part name: a card titled "Game" (New game's) is a region too.
	return page
		.getByRole('complementary', { name: 'Game', exact: true })
		.or(page.getByTestId('pane-over'));
}

/** A phone's bar along the bottom: Grim, then the pane's subjects. */
export function paneBar(page: Page): Locator {
	return page.getByTestId('pane-bar');
}

/** A tap on a touch screen, a click where the page has only a mouse. */
async function press(target: Locator, timeout?: number) {
	if (await target.page().evaluate(() => navigator.maxTouchPoints > 0))
		await target.tap({ timeout });
	else await target.click({ timeout });
}

/** The pane's views, each under the subject a phone's bar names (Trevor, 2026-11-18). */
const SUBJECTS = {
	Day: 'Game',
	Night: 'Game',
	Votes: 'Game',
	Bluffs: 'Game',
	Script: 'Game',
	Players: 'Players',
	Towns: 'Players',
	Rooms: 'Players',
	Chat: 'Players',
	Transcript: 'Players',
	Call: 'Players',
	Notes: 'Players',
	Seats: 'More',
	Sounds: 'More',
	Theme: 'More',
	History: 'Game',
	Session: 'More'
} as const;
export type PaneTab = keyof typeof SUBJECTS;

/**
 * Taps a tab in the pane's rail or a phone's rows, unless it is chosen already; from a row's own
 * "More tabs" when the pane is too narrow for it.
 */
async function choose(pane: Locator, rail: string, name: string) {
	const list = pane.getByRole('tablist', { name: rail, exact: true });
	const trigger = list.getByRole('tab', { name: new RegExp(`^${name}`) });
	await expect(list).toBeVisible();
	const more = list.locator('..').getByRole('button', { name: 'More tabs' });
	const rest = pane.page().getByRole('menu', { name: 'More tabs' });
	// The rail measures its room a moment after it shows, so the view can move out of (or into)
	// More tabs between the look and the tap: a tap that finds its target gone looks again.
	await expect(async () => {
		if (await rest.isVisible()) await press(rest.getByRole('menuitem', { name }), 2_000);
		else if (!(await trigger.count())) {
			await press(more, 2_000);
			await press(rest.getByRole('menuitem', { name }), 2_000);
		} else if ((await trigger.getAttribute('aria-selected')) !== 'true')
			await press(trigger, 2_000);
		await expect(trigger).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 });
	}).toPass();
}

/**
 * Opens the pane at a view. Beside the board the pane always shows and its rail holds every
 * view, one tap each (Trevor, 2026-12-22, "A: one side rail"); on a phone, its subject in the
 * bar along the bottom, then the view in the subject's own row.
 */
export async function openPane(page: Page, tab?: PaneTab) {
	await closeSettingsWindow(page);
	const pane = storytellerPane(page);
	const bar = paneBar(page);
	// Beside the board the pane shows, on a phone the bar: whichever, once the board is up.
	await expect(pane.or(bar).first()).toBeVisible();
	const subject = tab ? SUBJECTS[tab] : undefined;
	if (await bar.isVisible()) {
		if (subject) await choose(bar, 'Game', subject);
		else if (!(await pane.isVisible())) await choose(bar, 'Game', 'Game');
		await expect(pane).toBeVisible();
		if (tab && subject) await choose(pane, `${subject} views`, tab);
	} else if (tab) await choose(pane, 'Game', tab);
	return pane;
}

/** The pane's tab for a view that shows: the rail's beside the board, its subject's row's on a phone. */
export function paneTab(page: Page, tab: PaneTab): Locator {
	return storytellerPane(page)
		.getByRole('tablist', { name: new RegExp(`^(Game|${SUBJECTS[tab]} views)$`) })
		.getByRole('tab', { name: new RegExp(`^${tab}`) });
}

/** Back to the board: a phone's Grim tab, as a phone user does; beside the board the pane stays. */
export async function closePane(page: Page) {
	await closeSettingsWindow(page);
	const bar = paneBar(page);
	if (!(await bar.isVisible())) return;
	const grim = bar.getByRole('tab', { name: 'Grim', exact: true });
	// Pressed again when the bar was still changing under the tap, as `choose` does.
	await expect(async () => {
		if ((await grim.getAttribute('aria-selected')) !== 'true') await press(grim, 2_000);
		await expect(storytellerPane(page)).toBeHidden({ timeout: 2_000 });
	}).toPass();
}

/** The pane's Day tab (Trevor, 2026-11-16: the Day sheet's place). */
export async function paneDay(page: Page): Promise<Locator> {
	const pane = await openPane(page, 'Day');
	const day = pane.getByTestId('pane-day');
	await expect(day).toBeVisible();
	return day;
}

/** Whether the pane is a phone's, over the board from the bar, rather than beside it. */
export async function paneIsSheet(page: Page): Promise<boolean> {
	const beside = page.getByRole('complementary', { name: 'Game', exact: true });
	const bar = paneBar(page);
	await expect(beside.or(bar).first()).toBeVisible();
	return !(await beside.isVisible());
}

/**
 * Opens the Storyteller's Players, the pane's second tab (plan M86; Trevor, 2026-10-29:
 * Messages folded into Players).
 */
export async function openPlayers(page: Page) {
	return openPane(page, 'Players');
}

/** A player's row in Players. */
export function playerRow(players: Locator, name: string): Locator {
	return players.getByTestId('room-player').filter({ hasText: name });
}

/**
 * Chooses `item` in a player's ⋯ on Players, which holds all that can be done about them (Trevor,
 * 2026-12-24), and gives back Players.
 */
export async function playerAction(page: Page, name: string, item: string): Promise<Locator> {
	const players = await openPlayers(page);
	await press(players.getByRole('button', { name: `More for ${name}`, exact: true }));
	await press(page.getByRole('menuitem', { name: item }));
	return players;
}

/**
 * The day timer's full controls: the toolbar's timer (Trevor, 2026-11-18), the only one since
 * the Day moved into the pane (2026-11-16), opened under it, or as a phone's sheet (2026-12-23).
 * A phone's pane closes first.
 */
export async function boardTimer(page: Page): Promise<Locator> {
	const controls = page.getByTestId('timer-controls');
	if (!(await controls.isVisible())) {
		await closePane(page);
		await page
			.locator('.toolbar-timer')
			.getByTestId('day-timer')
			.getByRole('button', { name: /Open controls$/ })
			.tap();
	}
	await expect(controls).toBeVisible();
	return controls;
}

/** The day timer's settings, behind the cog on its controls, which they replace. */
export async function timerSettings(page: Page): Promise<Locator> {
	await boardTimer(page);
	await page.getByRole('button', { name: 'Timer settings' }).tap();
	const settings = page.getByTestId('timer-settings');
	await expect(settings).toBeVisible();
	await expect(page.getByTestId('timer-controls')).toBeHidden();
	return settings;
}

/**
 * The timer with Back to town and Start: the toolbar's own where there is room, or on a phone,
 * where the toolbar shows the clock only (Trevor, 2026-11-18), its sheet's.
 */
export async function timerControls(page: Page): Promise<Locator> {
	const bar = page.locator('.toolbar-timer').getByTestId('day-timer');
	await expect(bar).toBeVisible();
	if (await bar.getByRole('button', { name: 'Back to town' }).isVisible()) return bar;
	return boardTimer(page);
}

/** Closes the timer's sheet, if a phone opened it for its controls. */
export async function closeTimerSheet(page: Page) {
	const sheet = page.getByTestId('timer-controls');
	if (!(await sheet.isVisible())) return;
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

/**
 * Closes the pane over a step: on a phone the step closes with its sheet; beside the board it
 * stays, the pane's Night tab.
 */
export async function closeStep(page: Page, step: Locator) {
	await closePane(page);
	if (await paneIsSheet(page)) await expect(step).toBeHidden();
}

/**
 * Taps a button in one of the pane's views, where the board's ⋯ items went (Trevor,
 * 2026-11-18). Seats' and Session's buttons all close a phone's sheet.
 */
export async function paneButton(page: Page, view: PaneTab, name: string | RegExp) {
	const sheet = await paneIsSheet(page);
	const pane = await openPane(page, view);
	await press(pane.getByRole('button', { name, exact: typeof name === 'string' }));
	// Each of these goes back to the board on a phone first.
	if (sheet) await expect(storytellerPane(page)).toBeHidden();
}

/**
 * Opens one of the windows of this game's settings from Session (Trevor, 2027-01-01, "One
 * list"), and gives it back. `openPane` and `closePane`
 * close it first.
 */
export async function settingsWindow(
	page: Page,
	name: 'Day and votes' | 'Who can come in'
): Promise<Locator> {
	const session = (await openPane(page, 'Session')).getByTestId('pane-session');
	await press(session.getByRole('button', { name, exact: true }));
	const dialog = page.getByRole('dialog', { name, exact: true });
	await expect(dialog).toBeVisible();
	return dialog;
}

async function closeSettingsWindow(page: Page) {
	const settings = page.getByTestId('session-settings');
	if (!(await settings.isVisible())) return;
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
}

/** Opens Public listing, first in Call's Room Settings (Trevor, 2027-01-01). */
export async function openListing(page: Page): Promise<Locator> {
	const call = await openPane(page, 'Call');
	await press(call.getByRole('button', { name: /^Public listing/ }));
	const dialog = page.getByRole('dialog', { name: 'Public listing' });
	await expect(dialog).toBeVisible();
	return dialog;
}

/**
 * A phone's board as tall as it was before the bar along the bottom took its room (Trevor,
 * 2026-12-17, "B Bottom tabs"), for tests that measure how the board lays out a crowded seat's
 * reminders or the corner's lines: on the shorter board they run out of room sooner.
 */
export async function roomAboveBar(page: Page) {
	if (test.info().project.name !== 'phone') return;
	const size = page.viewportSize()!;
	await page.setViewportSize({ width: size.width, height: size.height + 72 });
}

/** Turns a switch in Settings > Storyteller, which the game on screen takes too. */
export async function storytellerSetting(page: Page, label: string) {
	await page.getByRole('button', { name: /^(Open menu|Menu)$/ }).tap();
	await page
		.getByRole('dialog', { name: APP_NAME })
		.getByRole('button', { name: 'Settings' })
		.tap();
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Last Orders' })
		.tap();
	await settings.getByText(label, { exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).first().tap();
	await expect(settings).toBeHidden();
}
