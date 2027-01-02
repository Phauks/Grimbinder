import { expect, test, type Page } from '@playwright/test';
import { openGameInfo, pickScript, toBoard, chooseScript, openGameTab } from './new-game.ts';
import { paneButton, openPane, closePane } from './players.ts';
import { nameSeat } from './seat-name.ts';
import { expectInRoom } from './player-status.ts';
import { openProfile, setPlayerName } from './player-name.ts';

// A new script means a new game, never a change mid-game (Trevor, 2026-10-24): New game in
// the board's menu, now the pane's Session, opens "a tiny modal version of the new game screen",
// and the room, seat count and player names carry over. It was in Game info until 2026-10-26,
// and is in Session only once the game has ended, in End game's place (Trevor, 2026-10-26).

/** Ends the game from the pane's Session, with Good winning. */
async function endGame(page: Page) {
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Good won');
}

/** New game is in the pane's Session once the game has ended (Trevor, 2026-10-26). */
async function newGameFromMenu(page: Page) {
	await paneButton(page, 'Session', 'New game');
}

async function startFirstRound(page: Page, { keepSeats }: { keepSeats?: boolean } = {}) {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	if (keepSeats !== undefined) await setKeepSeats(page, keepSeats);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

/** New game's Keep seats (Trevor, 2026-12-13), once it has found the last game's seats. */
async function setKeepSeats(page: Page, on: boolean) {
	await openGameTab(page, 'Settings');
	const keep = page.getByRole('checkbox', { name: 'Keep seats' });
	await expect(keep).toBeEnabled();
	if ((await keep.isChecked()) !== on) await page.getByText('Keep seats', { exact: true }).tap();
	if (on) await expect(keep).toBeChecked();
	else await expect(keep).not.toBeChecked();
}

test('New game in the board menu, once the game ends, starts the next game with the same players', async ({
	page
}) => {
	await startFirstRound(page);
	const board = page.url();
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill('Ana');
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await sheet.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Ana' })
		.getByRole('button', { name: 'Barkeep', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// Game info has no New game, and no pencil (the Storyteller is the Profile's name).
	const info = await openGameInfo(page);
	await expect(info.getByRole('button', { name: 'New game' })).toHaveCount(0);
	await expect(info.getByTestId('game-info-edit')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(info).toBeHidden();

	// The game is ended first; New game then opens with nothing to ask.
	await endGame(page);
	await newGameFromMenu(page);
	await expect(page.getByRole('alertdialog', { name: 'Start a new game?' })).toHaveCount(0);
	// New game in a sheet over the board: script, mode and room vote, and the same script
	// preview as the New game screen (Trevor, 2026-10-24).
	const newGame = page.getByRole('dialog', { name: 'New game' });
	// Its Room vote opens over the board, not /vote (Trevor, 2026-11-01, plan J43).
	await newGame.getByRole('button', { name: 'Room vote' }).tap();
	const vote = page.getByRole('dialog', { name: 'Room vote' });
	await expect(vote.getByText('Vote on the next game', { exact: true })).toBeVisible();
	expect(page.url()).toBe(board);
	await vote.getByRole('button', { name: 'Close' }).tap();
	await expect(vote).toHaveCount(0);
	const preview = newGame.getByTestId('script-preview');
	await expect(preview).toContainText('Barkeep');
	await chooseScript(page, 'Bad Blood', newGame);
	await expect(preview).toContainText('Godparent');
	await newGame.getByRole('button', { name: 'Create game' }).tap();

	// Character selection of the next game, then its board: the same seats and names.
	await toBoard(page);
	expect(page.url()).not.toBe(board);
	await expect(page.getByTestId('script-title')).toContainText('Bad Blood');
	await expect(page.getByTestId('seat')).toHaveCount(8);
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 1: Ana"]')).toBeAttached();

	// The old game is over, in History, and stays on its own script.
	await page.goto(board);
	await expect(page.getByTestId('script-title')).toContainText('First Round');
	await expect(page.getByTestId('game-over')).toBeVisible();
});

test('closing New game from an ended game changes nothing', async ({ page }) => {
	await startFirstRound(page);
	// Character selection is in the pane's Session until Start game.
	const more = await openPane(page, 'Session');
	await expect(more.getByRole('button', { name: 'Character selection' })).toBeVisible();
	await closePane(page);

	await endGame(page);
	await newGameFromMenu(page);
	const newGame = page.getByRole('dialog', { name: 'New game' });
	await expect(newGame).toBeVisible();
	await newGame.getByRole('button', { name: 'Close' }).tap();
	await expect(newGame).toBeHidden();
	await expect(page.getByTestId('script-title')).toContainText('First Round');
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Good won');
});

test('players carry only into the game started from that sheet, never a later one', async ({
	page
}) => {
	await startFirstRound(page);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill('Ana');
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	const board = page.url();

	// The sheet is left without starting or closing it: a reload, or leaving the board.
	await endGame(page);
	await newGameFromMenu(page);
	await expect(page.getByRole('dialog', { name: 'New game' })).toBeVisible();
	await page.reload();

	// A brand-new game from New game with Keep seats off starts with no names, and the old
	// game stays as it was.
	await startFirstRound(page, { keepSeats: false });
	expect(page.url()).not.toBe(board);
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 1:"]')).toBeAttached();
	await expect(page.locator('[data-testid="seat"][aria-label*="Ana"]')).toHaveCount(0);
	await page.goto(board);
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Good won');
});

test("Keep seats on New game keeps the last game's seats, from the board or from Home", async ({
	page
}) => {
	// Trevor, 2026-12-13: "Upon creating a new game, allow storytellers to retain user seats in
	// case ppl don't move"; in a day of games "seats had to be resat" between them.
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	// No game yet: nothing to keep, so the switch is off and can't be turned on.
	const keep = page.getByRole('checkbox', { name: 'Keep seats' });
	await expect(keep).not.toBeChecked();
	await expect(keep).toBeDisabled();
	await startFirstRound(page);
	await nameSeat(page, 1, 'Ana');
	await nameSeat(page, 3, 'Ben');

	// The switch says whose names come along (Trevor, 2026-12-23), so a leftover one shows first.
	await page.goto('/new-game');
	const names = page.getByTestId('kept-names').getByTestId('player-badge');
	await expect(names).toHaveText(['Ana', 'Ben']);

	// From Home's New game, without ending the game: on by default, the same seats and names.
	await startFirstRound(page, { keepSeats: true });
	await nameSeat(page, 4, 'Cy');
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 1: Ana"]')).toBeAttached();
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 3: Ben"]')).toBeAttached();

	// From the board's New game with Keep seats off: the seat count stays, the names go.
	await endGame(page);
	await newGameFromMenu(page);
	const newGame = page.getByRole('dialog', { name: 'New game' });
	await openGameTab(newGame, 'Settings');
	const sheetKeep = newGame.getByRole('checkbox', { name: 'Keep seats' });
	await expect(sheetKeep).toBeChecked();
	// Two names fit a phone; the rest are counted.
	await expect(newGame.getByTestId('kept-names')).toHaveText(/^Ana\s*Ben\s*\+1$/);
	await newGame.getByText('Keep seats', { exact: true }).tap();
	await expect(sheetKeep).not.toBeChecked();
	await newGame.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	await expect(page.locator('[data-testid="seat"][aria-label*="Ana"]')).toHaveCount(0);
});

// Trevor, 2026-12-28 and 2026-12-31: "I was hosting a game but it said wildheart also had a
// seat", "a carry over from a previous game with keep seats?".
test('Keep seats never seats whoever runs the next game', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem('grim-games-room-name', JSON.stringify('Wildheart'))
	);
	await page.goto('/new-game');
	await startFirstRound(page);
	await nameSeat(page, 1, 'Wildheart');
	await nameSeat(page, 3, 'Ben');
	await page.goto('/new-game');
	await expect(page.getByTestId('kept-names').getByTestId('player-badge')).toHaveText(['Ben']);
	await startFirstRound(page, { keepSeats: true });
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 3: Ben"]')).toBeAttached();
	await expect(page.locator('[data-testid="seat"][aria-label*="Wildheart"]')).toHaveCount(0);
});

test("a phone in the room keeps its seat in a new game from Home's New game", async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-12-13: "the room was always the same, but between the same scripts or
	// different scripts, seats had to be resat".
	test.setTimeout(90_000);
	await startFirstRound(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');
	await page.goto(board);
	await nameSeat(page, 3, 'Alex');
	const status = phone.getByTestId('player-status-row');
	await expect(status).toHaveAttribute('data-seat', '3');

	// Another script, from Home's New game.
	await page.goto('/new-game');
	await pickScript(page, 'Bad Blood');
	await setKeepSeats(page, true);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(phone.getByRole('heading', { name: 'Bad Blood', level: 1 })).toBeVisible();
	await expect(status).toHaveAttribute('data-seat', '3');
	await phoneContext.close();
});
