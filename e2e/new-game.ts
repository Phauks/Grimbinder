import { expect, type Locator, type Page } from '@playwright/test';
import { setPlayerName } from './player-name.ts';
import { openSettingsDialog } from './shell.ts';
import { paneButton } from './players.ts';

const BASE_THREE = ['Trouble Brewing', 'Bad Moon Rising', 'Sects & Violets'];

/** Picks `name` from a drop-down, unless it already shows it. */
export async function pickOption(page: Page, trigger: Locator, name: string): Promise<void> {
	if ((await trigger.textContent())?.trim() === name) return;
	const option = page.getByRole('option', { name, exact: true });
	// A tap straight after the page loads can land before the drop-down listens, the trigger's
	// or the option's (on a slow CI runner, Saved tapped and Starter still shown): try again.
	// Taps, not clicks: a click leaves the mouse where a later toast shows, pausing it there.
	await expect(async () => {
		if (!(await option.isVisible())) await trigger.tap();
		await expect(option).toBeVisible({ timeout: 2000 });
		await option.tap({ timeout: 2000 });
		await expect(trigger).toHaveText(name, { timeout: 2000 });
	}).toPass();
}

/**
 * Chooses a script by its Collection drop-down, then its line in the Script list (New game,
 * Trevor 2026-12-17) or its Script drop-down (elsewhere, Trevor 2026-12-16): one of the base
 * three from Starter, or a script already listed in the chosen collection. `scope` is the
 * picker's dialog or panel when it is not New game's own.
 */
export async function chooseScript(
	page: Page,
	name: string,
	scope: Page | Locator = page
): Promise<void> {
	if (BASE_THREE.includes(name)) {
		await chooseClocktower(scope);
		await chooseCollection(page, 'Starter', scope);
	}
	const list = scope.getByTestId('script-list').filter({ visible: true }).first();
	if (await list.count()) {
		const line = list.getByText(name, { exact: true });
		// A tap on touch screens, a click in a computer window.
		if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await line.tap();
		else await line.click();
		await expect(list.getByTestId('script-choice')).toHaveText(name);
		return;
	}
	await pickOption(
		page,
		scope.getByTestId('script-choice').filter({ visible: true }).first(),
		name
	);
}

/**
 * Chooses New game's game (Trevor, 2026-12-17), which lists only that game's collections and
 * picks its first script: All games in the Category drop-down, then the game's line in the
 * list it loads (Trevor, 2026-12-18).
 */
export async function chooseGame(scope: Page | Locator, name: string): Promise<void> {
	const page = 'goto' in scope ? scope : scope.page();
	const chosen = scope.getByTestId('new-game-game');
	if ((await chosen.textContent())?.trim() === name) return;
	const line = scope.getByTestId('new-game-games').getByText(name, { exact: true });
	if (!(await line.isVisible())) await chooseGameCategory(page, 'All games');
	// A tap on touch screens, a click in a computer window.
	if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await line.tap();
	else await line.click();
	await expect(chosen).toHaveText(name);
}

/**
 * New game opens on Last Orders (Trevor, 2026-12-26), so a test that plays Blood on the
 * Clocktower's scripts picks it first. It is in the list New game opens on. Nothing to do where
 * no game is picked. `scope` is the window it is picked in, or another device's page.
 */
export async function chooseClocktower(scope: Page | Locator): Promise<void> {
	const chosen = scope.getByTestId('new-game-game');
	const script = scope.getByTestId('script-collection').or(scope.getByTestId('script-list'));
	await expect(chosen.or(script).first()).toBeVisible();
	if ((await chosen.count()) === 0) return;
	await chooseGame(scope, 'Blood on the Clocktower');
}

/** Sets New game's Category drop-down, which loads the list of its games. */
export async function chooseGameCategory(page: Page, name: string): Promise<void> {
	await pickOption(page, page.getByTestId('new-game-category'), name);
}

/**
 * New game for a game with no script (Trevor, 2026-12-18: New game only picks the game): the
 * Game, then Create, which opens the game's own screen on its setup.
 */
export async function createGame(page: Page, name: string, path: RegExp): Promise<void> {
	await page.goto('/new');
	await chooseGame(page, name);
	await expect(page.getByTestId('word-game-players')).toHaveCount(0);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(path);
}

/** Adds each name with a game's setup field for the next player; each gets its seat disc. */
export async function addPlayers(page: Page, names: readonly string[]): Promise<void> {
	const field = page.getByTestId('word-game-add-player');
	for (const name of names) {
		await field.fill(name);
		await field.press('Enter');
	}
	await expect(page.getByTestId('word-game-player')).toHaveCount(names.length);
}

/** One side of the script list's Collections or Custom (Trevor, 2026-12-22, option B). */
async function chooseScriptSide(side: Locator, name: 'Collections' | 'Custom'): Promise<void> {
	const option = side.getByRole('radio', { name, includeHidden: true });
	// A tap straight after the page loads can land before the choice listens.
	await expect(async () => {
		if (!(await option.isChecked())) await side.getByText(name, { exact: true }).tap();
		await expect(option).toBeChecked({ timeout: 2000 });
	}).toPass();
}

const scriptSide = (scope: Page | Locator) =>
	scope.getByTestId('script-side').filter({ visible: true }).first();

/** Custom in the Script card: the import field over this device's scripts. */
export async function chooseCustom(page: Page, scope: Page | Locator = page): Promise<void> {
	await chooseScriptSide(scriptSide(scope), 'Custom');
}

/** Sets the Collection drop-down, on its side of Collections or Custom where there is one. */
export async function chooseCollection(
	page: Page,
	name: string,
	scope: Page | Locator = page
): Promise<void> {
	const collection = scope.getByTestId('script-collection').filter({ visible: true }).first();
	await expect(collection.or(scriptSide(scope)).first()).toBeVisible();
	if (await scriptSide(scope).count()) await chooseScriptSide(scriptSide(scope), 'Collections');
	await pickOption(page, collection, name);
}

/**
 * Chooses New game's script: one of the base three, or any other script found by typing its
 * name in the Choose a script sheet, which Find more scripts opens.
 */
export async function pickScript(page: Page, name: string): Promise<void> {
	if (BASE_THREE.includes(name)) return chooseScript(page, name);
	const field = await openCustomSheet(page);
	const sheet = page.getByTestId('script-sheet');
	await sheet.getByRole('searchbox', { name: 'Find a script' }).fill(name);
	await sheet.getByRole('button').filter({ hasText: name }).first().tap();
	await expect(sheet).toBeHidden();
	await expect(field).toHaveText(name);
}

/**
 * Opens the Choose a script sheet on this device's scripts, from the Collection list's last item
 * or Custom's Find scripts online; returns the chosen script.
 */
export async function openCustomSheet(page: Page, scope: Page | Locator = page) {
	const trigger = scope.getByTestId('script-collection').filter({ visible: true }).first();
	const find = page.getByRole('option', { name: 'Find more scripts' });
	const sheet = page.getByTestId('script-sheet');
	const chosen = scope.getByTestId('script-choice').filter({ visible: true }).first();
	const online = scope.getByRole('button', { name: 'Find scripts online' });
	await expect(trigger.or(online).first()).toBeVisible();
	if (await online.isVisible()) {
		await online.tap();
		await sheet.getByRole('combobox', { name: 'Where' }).tap();
		await page.getByRole('option', { name: 'On this device', exact: true }).tap();
		return chosen;
	}
	// The option's tap sits inside the retry too: a list that opened late can close again on the
	// retry's second tap of the trigger, which left a bare tap waiting on a hidden option.
	await expect(async () => {
		if (!(await sheet.isVisible())) {
			if (!(await find.isVisible())) await trigger.tap();
			await find.tap({ timeout: 2000 });
		}
		await expect(sheet).toBeVisible({ timeout: 2000 });
	}).toPass();
	return chosen;
}

/**
 * Names the Storyteller: the Profile's name, set from Settings over the board, which the board
 * then gives its game (Trevor, 2026-10-30: "All connected to profile name").
 */
export async function nameStoryteller(page: Page, name: string): Promise<void> {
	const settings = await openSettingsDialog(page);
	await settings.getByRole('button', { name: 'Profile', exact: true }).tap();
	await setPlayerName(page, name);
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
}

/**
 * After Start game: every start goes on to Character selection (Trevor, 2026-10-23; Game
 * settings opens there since 2026-10-29); this goes on from there to the board without a bag.
 */
export async function toBoard(page: Page): Promise<void> {
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	// A tap on touch screens: a click would leave the mouse over the board, pausing its toasts.
	const shortcut = page.getByTestId('setup-to-board');
	if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await shortcut.tap();
	else await shortcut.click();
	await expect(page).toHaveURL(/\/game\/[\w-]+$/);
}

/** Game info's name: "Game info: Trouble Brewing", the script its title. */
export const GAME_INFO = /^Game info/;

/**
 * Game info: from the script's name on the board, or from the pane's More, Session where the board hides the corner
 * (a spectator's too, Trevor 2026-11-18).
 */
export async function openGameInfo(page: Page) {
	const corner = page.getByTestId('mode-menu');
	// Once the board is up, so a corner still on its way isn't taken for a hidden one.
	await expect(page.getByTestId('cover-button')).toBeVisible();
	if (await corner.isVisible()) await corner.tap();
	else await paneButton(page, 'Session', 'Game info');
	return page.getByRole('dialog', { name: GAME_INFO });
}

/**
 * Switches these special rules on from Character selection, where a game's rules are chosen
 * since 2026-10-29 (Trevor): the screen opens again on them as the sheet closes.
 */
export async function chooseRulesOnSetup(page: Page, ...names: string[]): Promise<void> {
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const button = page.getByTestId('setup-special-rules');
	await button.tap();
	const dialog = page.getByRole('dialog', { name: 'Special rules' });
	const list = dialog.getByTestId('special-rules');
	for (const name of names) {
		await list.getByText(name, { exact: true }).tap();
		await expect(list.getByRole('checkbox', { name, includeHidden: true })).toBeChecked();
	}
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(dialog).toBeHidden();
	await expect(button).toHaveText(`Special rules ${names.length}`);
}

/** New game's Modes and rules button (Trevor, 2026-12-17: one button, one dialog). */
export const modesAndRules = (page: Page): Locator =>
	page.getByRole('main').getByTestId('modes-and-rules');

/** Opens New game's Modes and rules dialog. */
export async function openModesAndRules(page: Page): Promise<Locator> {
	await modesAndRules(page).tap();
	const dialog = page.getByRole('dialog', { name: 'Modes and rules' });
	await expect(dialog).toBeVisible();
	return dialog;
}

/**
 * Picks exactly these game modes on New game, in this order (the first is the game's, each
 * other stacks on it), each named as the dialog shows it: `Whale Buffet (Beta)`. None is
 * Standard.
 */
export async function pickModes(page: Page, ...labels: string[]): Promise<void> {
	const dialog = await openModesAndRules(page);
	const list = dialog.getByTestId('game-modes');
	const on = list.getByRole('checkbox', { checked: true, includeHidden: true });
	// Each switch's label holds its hidden checkbox: tap the label to turn it off.
	while ((await on.count()) > 0) await on.first().locator('xpath=ancestor::label[1]').tap();
	for (const name of labels) {
		await list.getByText(name, { exact: true }).tap();
		await expect(list.getByRole('checkbox', { name, includeHidden: true })).toBeChecked();
	}
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(dialog).toBeHidden();
}
