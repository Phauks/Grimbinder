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

// Game info has every line the board corner can show, so a phone whose corner has no room
// still reads them (Trevor, 2026-10-23: "on mobile I can't see the join code or game time").

test('Game info shows the join code, the day or night, Game time and watchers; the code opens Share', async ({
	page
}) => {
	await page.clock.install();
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	let info = await openGameInfo(page);
	const row = (field: string) => info.locator(`tr[data-field="${field}"] td:last-child`);
	await expect(row('join-code')).toHaveText('None');
	// Game phase and Game time are lines of their own (Trevor, 2026-10-26); only Game phase
	// says Setup ("game time should no longer say setup").
	await expect(info.locator('tr[data-field="phase"] th')).toHaveText('Game phase');
	await expect(row('phase')).toHaveText('Setup');
	await expect(row('game-time')).toHaveText('0:00');
	await expect(row('watchers')).toHaveText('None');

	// The join code opens Share, which opens the room; its code then shows in Game info.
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

test('an eye on each Game info line chooses what the board corner shows, as Settings > Board does', async ({
	page
}) => {
	// Trevor, 2026-10-24: "an eye toggle on each line in game info, and that is how it is
	// decided what will populate in the bottom left".
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const corner = page.getByTestId('script-title');
	await expect(corner).toContainText('by The Pandemonium Institute');
	await expect(page.getByTestId('board-players')).toHaveCount(0);

	let info = await openGameInfo(page);
	// Every line but the script's name, which is the way into Game info.
	await expect(info.locator('tr[data-field="script"] [data-testid="corner-eye"]')).toHaveCount(0);
	const author = info.getByRole('button', { name: 'Author on the board' });
	await expect(author).toHaveAttribute('aria-pressed', 'true');
	await author.tap();
	await expect(author).toHaveAttribute('aria-pressed', 'false');
	const players = info.getByRole('button', { name: 'Players on the board' });
	await expect(players).toHaveAttribute('aria-pressed', 'false');
	await players.tap();
	// Game phase and Game time each have their own eye (Trevor, 2026-10-26).
	const phaseEye = info.getByRole('button', { name: 'Game phase on the board' });
	await expect(phaseEye).toHaveAttribute('aria-pressed', 'true');
	// Level with the label it belongs to (Trevor, 2026-10-26: "eyeballs in game info seem
	// slightly higher than the thing they identify with").
	const eyeBox = (await phaseEye.locator('svg').boundingBox())!;
	const labelBox = (await info.locator('tr[data-field="phase"] th').boundingBox())!;
	expect(Math.abs(eyeBox.y + eyeBox.height / 2 - (labelBox.y + labelBox.height / 2))).toBeLessThan(
		2
	);
	await phaseEye.tap();
	await page.keyboard.press('Escape');
	await expect(info).toBeHidden();
	await expect(corner).not.toContainText('by The Pandemonium Institute');
	await expect(page.getByTestId('board-players')).toBeAttached();
	await expect(page.getByTestId('board-phase')).toHaveCount(0);
	await expect(page.getByTestId('board-game-clock')).toContainText('0:00');

	// The same choices in the pane's Theme, beside the board, and after a reload.
	await page.reload();
	const settings = await openBoardTheme(page, 'Board');
	const authorSetting = settings.getByRole('checkbox', { name: 'Author', exact: true });
	await expect(authorSetting).not.toBeChecked();
	await settings.getByText('Author', { exact: true }).tap();
	await expect(authorSetting).toBeChecked();
	await closePane(page);
	await expect(corner).toContainText('by The Pandemonium Institute');
	info = await openGameInfo(page);
	await expect(info.getByRole('button', { name: 'Author on the board' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

test('the board corner and Game info name the game being played, with an eye', async ({ page }) => {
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
	await expect(info.locator('tr[data-field="game"] td:last-child')).toHaveText('Werewolf');
	const eye = info.getByRole('button', { name: 'Game on the board' });
	await expect(eye).toHaveAttribute('aria-pressed', 'true');
	await eye.tap();
	await expect(eye).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByTestId('board-game')).toHaveCount(0);
	await eye.tap();

	// Blood on the Clocktower is named the same way.
	await page.keyboard.press('Escape');
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('board-game')).toHaveText('Blood on the Clocktower');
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
