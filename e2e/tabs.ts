import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Where a player's tab went in the game screen (PlayerPane), every view in one rail beside the
 * grim, and each under its subject in a phone's bar: Script, Night and History are views of the pane's Game, Chat, Transcript, Call (online play) and Notes of its Players, and the Grim is the board, with a tab of its own only in a
 * phone's bar.
 */
const PANE_SUBJECT: Record<string, string> = {
	Script: 'Game',
	Night: 'Game',
	Votes: 'Game',
	History: 'Game',
	Guesses: 'Game',
	Rooms: 'Players',
	Chat: 'Players',
	Transcript: 'Players',
	Call: 'Players',
	Notes: 'Players',
	Theme: 'More',
	Session: 'More'
};

/** The player's game screen, the grim with the pane, rather than the script's page of tabs. */
export function playerFrame(scope: Page | Locator): Locator {
	return scope.locator('[data-testid="player-pane"], [data-testid="player-screen-bar"]');
}

/**
 * Opens a tab, from the ⋯ menu when it is not on the row (a phone has no room for all). In the
 * player's game screen, the pane's view of that name, its subject chosen first, or the grim.
 */
export async function openTab(page: Page | Locator, name: string) {
	// Its name carries a count when something waits there (Chat: unread lines).
	const tab = page.getByRole('tab', { name: new RegExp(`^${name}(?![a-z])`) });
	await expect(page.getByRole('tab').first()).toBeVisible();
	// Every tab is on the row until it has been measured, and the script's page of tabs can show
	// before the game screen takes its place: what has gone is looked for again.
	await expect(async () => {
		if (!(await tab.count()) && (await playerFrame(page).count())) {
			// Beside the pane the grim is always shown. With a bar it has a tab, which came after
			// the first look.
			if (name === 'Grim') {
				await expect(page.getByTestId('player-screen-bar')).toHaveCount(0, { timeout: 500 });
				return;
			}
			const subject = PANE_SUBJECT[name];
			// Its name carries a count when something waits there (Players: unread chat).
			if (subject)
				await page
					.getByRole('tab', { name: new RegExp(`^${subject}(?![a-z])`) })
					.first()
					.tap({ timeout: 5000 });
		} else if (!(await tab.count())) {
			await page.getByRole('button', { name: 'More tabs' }).tap({ timeout: 5000 });
			// Its count follows its name in the row.
			await page
				.getByRole('menuitem', { name: new RegExp(`^${name}(?![a-z])`) })
				.tap({ timeout: 5000 });
		}
		await tab.tap({ timeout: 5000 });
	}).toPass();
}

/** Opens a Workshop item's Manage window, by its title, unless it is open already. */
export async function openManage(page: Page) {
	const manage = page.getByTestId('workshop-manage');
	if (!(await manage.isVisible()))
		await page.getByRole('button', { name: 'Manage', exact: true }).tap();
	await expect(manage).toBeVisible();
}

/**
 * Opens the player's Notes and returns where they show: in the game screen, the pane's Players;
 * on the script's page, their own tab on a phone, or beside the chosen tab where the screen has
 * room (plan E3), turned on from the Notes button at the end of the tabs' bar.
 */
export async function openNotes(scope: Page | Locator): Promise<Locator> {
	await expect(scope.getByRole('tab').first()).toBeVisible();
	if (await playerFrame(scope).count()) {
		await openTab(scope, 'Notes');
		return scope.getByTestId('player-pane-notes');
	}
	const tab = scope.getByRole('tab', { name: 'Notes', exact: true });
	if (await tab.count()) {
		await tab.tap();
		return scope.getByRole('tabpanel', { name: 'Notes' });
	}
	const toggle = notesToggle(scope);
	if ((await toggle.getAttribute('aria-pressed')) !== 'true') await toggle.tap();
	return scope.getByRole('complementary', { name: 'Notes' });
}

/** The Notes button at the end of the tabs' bar, where Notes show beside the chosen tab. */
export const notesToggle = (scope: Page | Locator) =>
	scope.locator('[data-bottom-bar]').getByRole('button', { name: 'Notes', exact: true });

/** The tabs' names, with Notes last whether they are a tab or shown beside one. */
export async function tabNames(scope: Page | Locator): Promise<string[]> {
	const names = (await scope.getByRole('tab').allTextContents()).map((name) => name.trim());
	return (await notesToggle(scope).count()) ? [...names, 'Notes'] : names;
}

/**
 * The player's grim is showing: its tab chosen, on the script's page or a phone's bar, or
 * always, beside the game screen's pane where the screen has room.
 */
export async function expectOnGrim(scope: Page | Locator) {
	const tab = scope.getByRole('tab', { name: 'Grim', exact: true });
	await expect(async () => {
		if (!(await tab.count()) && (await scope.getByTestId('player-pane').count())) return;
		await expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: 500 });
	}).toPass();
}

/**
 * The player's game screen's own tabs, the same wherever it shows: the Grim, then the pane's
 * subjects, as a phone's bar names them or, beside the grim, as the rail groups their views.
 */
export async function frameNames(scope: Page | Locator): Promise<string[]> {
	const bar = scope.getByTestId('player-screen-bar');
	const names = async (tabs: Locator) =>
		(await tabs.getByRole('tab').allTextContents()).map((name) => name.trim());
	if (await bar.count()) return names(bar);
	const pane = scope.getByTestId('player-pane');
	if (!(await pane.count())) return [];
	const views = await names(pane.getByRole('tablist').first());
	return [...new Set(['Grim', ...views.map((view) => PANE_SUBJECT[view] ?? view)])];
}
