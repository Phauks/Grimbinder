import { walkThrough } from './night-step.ts';
import { expect, test } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import {
	chooseCollection,
	chooseGame,
	chooseScript,
	openGameInfo,
	pickScript,
	toBoard
} from './new-game.ts';
import { openBoardTheme } from './theme.ts';
import { closePane } from './players.ts';

// Game info has every line the board can show, so a phone whose board has no room
// still reads them (Trevor, 2026-10-23: "on mobile I can't see the join code or game time").

test('Game info shows the join code, the day or night, Game time and watchers; Share opens beside the code', async ({
	page
}) => {
	await page.clock.install();
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	let info = await openGameInfo(page);
	const row = (field: string) => info.locator(`[data-field="${field}"]`);
	await expect(row('join-code')).toHaveText('None');
	// Game phase and Game time are lines of their own (Trevor, 2026-10-26); only Game phase
	// says Setup ("game time should no longer say setup").
	await expect(info.getByText('Game phase', { exact: true })).toBeVisible();
	await expect(row('phase')).toHaveText('Setup');
	await expect(row('game-time')).toHaveText('0:00');
	await expect(row('watchers')).toHaveText('0');

	// Share, beside the join code, which opens the room; its code then shows in Game info.
	await info.getByTestId('info-join-code').tap();
	const share = page.getByRole('dialog', { name: 'Share' });
	const code = share.getByTestId('share-code');
	await expect(code).toHaveText(/^\d{3} \d{3}$/);
	const shown = (await code.textContent())!;
	await share.getByRole('button', { name: 'Close', exact: true }).tap();
	await expect(share).toBeHidden();

	// Game time counts from the first night.
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Imp', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'Start game', exact: true })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	const strip = walkThrough(page);
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await page.clock.runFor(65_000);

	info = await openGameInfo(page);
	await expect(row('join-code')).toHaveText(shown);
	await expect(row('phase')).toHaveText('Night 1');
	await expect(row('game-time')).toHaveText(/^1:0\d$/);
});

test('Theme > Board alone chooses which lines the board shows', async ({ page }) => {
	// Trevor, 2026-12-24: "Eyeballs in game info don't matter anymore? Can we remove".
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const line = page.getByTestId('script-title');
	await expect(line).toContainText('by The Pandemonium Institute');
	await expect(page.getByTestId('board-players')).toHaveCount(0);

	let settings = await openBoardTheme(page, 'Board');
	for (const name of ['Author', 'Players', 'Game phase'])
		await settings.getByText(name, { exact: true }).tap();
	await closePane(page);
	await expect(line).not.toContainText('by The Pandemonium Institute');
	await expect(page.getByTestId('board-players')).toBeAttached();
	await expect(page.getByTestId('board-phase')).toHaveCount(0);
	await expect(page.getByTestId('board-game-clock')).toContainText('0:00');

	// Game info still has what the board leaves out, and nothing there to switch.
	const info = await openGameInfo(page);
	await expect(info.locator('[data-field="byline"]')).toHaveText('by The Pandemonium Institute');
	await expect(info.locator('[data-field="phase"]')).toHaveText('Setup');
	await expect(info.locator('[aria-pressed]')).toHaveCount(0);

	// Kept after a reload, and back on.
	await page.reload();
	settings = await openBoardTheme(page, 'Board');
	const author = settings.getByRole('checkbox', { name: 'Author', exact: true });
	await expect(author).not.toBeChecked();
	await settings.getByText('Author', { exact: true }).tap();
	await expect(author).toBeChecked();
	await closePane(page);
	await expect(line).toContainText('by The Pandemonium Institute');
});

test('the board and Game info name the game being played', async ({ page }) => {
	// Trevor, 2026-12-17: "we need to include the game name, Werewolf, Mafia".
	await addGameFiles(page, 'werewolf');
	await page.goto('/new');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('board-game')).toHaveText('Werewolf');
	const info = await openGameInfo(page);
	await expect(info.locator('[data-field="game"]')).toHaveText('Werewolf');

	// Blood on the Clocktower is named the same way.
	await page.keyboard.press('Escape');
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('board-game')).toHaveText('Blood on the Clocktower');
});

test('Game info sits beside the script on a wide screen, whole, and is a sheet on a phone', async ({
	page
}) => {
	// Trevor, 2026-12-24, his pick "A: One column beside the board".
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const wide = (page.viewportSize()?.width ?? 0) >= 640;
	const info = await openGameInfo(page);
	await expect(info).toHaveAttribute('data-scope', wide ? 'popover' : 'drawer');
	await expect(info.getByRole('heading', { name: /Trouble Brewing$/ })).toBeVisible();
	// Nothing is cut off at the side, and every type's box shows its name whole.
	const cut = await info
		.locator('[data-type] span, [data-field]')
		.evaluateAll(
			(all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0).length
		);
	expect(cut).toBe(0);
	expect(await info.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

// A tester couldn't tell what the numbers on the tokens are (Trevor, 2026-12-22).
test('Game info says what the numbers on the tokens mean', async ({ page }) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const info = await openGameInfo(page);
	await info.getByTestId('info-tokens').tap();
	const numbers = page.getByRole('dialog', { name: 'Numbers on tokens' });
	await expect(numbers.getByTestId('token-numbers')).toContainText('First night order');
	await expect(numbers.locator('[data-token-face]')).toBeVisible();
	await numbers.getByRole('button', { name: 'Close' }).tap();
	await expect(numbers).toBeHidden();
});
