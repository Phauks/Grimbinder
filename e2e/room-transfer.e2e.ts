import { expect, test, type Page } from '@playwright/test';
import { nameStoryteller, toBoard, chooseScript } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { openPlayerSheet, sessionSection } from './players.ts';

// Room transfer (Trevor, 2026-10-28): "Storyteller A can transfer the rights of hosting the
// room to storyteller B so that people don't have to rejoin". The board's ⋯ > Room transfer
// (above End game, Trevor 2026-10-30) shows the room code and an eight-digit transfer code
// ("8 digits, not 6, so it looks different from a room code"); the other device types the room
// code on Join game, then ⋯ > Room transfer and the code, and the Storyteller's device allows
// it ("so that someone cannot just take the room without consent") once both show the same
// match check (2026-10-31). The old device is then put out of the room ("force the user out").

async function startGame(page: Page): Promise<{ board: string; code: string }> {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await nameStoryteller(page, 'Trevor');
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	return { board, code };
}

/** Opens Room transfer from the pane's Session and reads its code. */
async function openTransfer(page: Page, board: string, code: string): Promise<string> {
	if (new URL(page.url()).pathname !== board) await page.goto(board);
	// Above End game, in Session's Online room.
	const session = await sessionSection(page, 'Online room');
	await expect(session.getByRole('button')).toContainText(['Room transfer', 'End game']);
	await session.getByRole('button', { name: 'Room transfer' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Room transfer' });
	// The room code too, as the other device types both (Trevor, 2026-10-30).
	await expect(dialog.getByTestId('transfer-room-code')).toHaveText(
		`${code.slice(0, 3)} ${code.slice(3)}`
	);
	await expect(dialog.getByTestId('transfer-code')).toHaveText(/^\d{4} \d{4}$/);
	// "T-" marks it as a transfer code; it is never typed (Trevor, 2026-11-16).
	await expect(dialog.getByText('T-', { exact: true })).toBeVisible();
	await expect(dialog.getByTestId('transfer-time')).toHaveText(/^Expires in [12]:\d\d$/);
	// The transfer code starts hidden behind dots (Trevor, 2026-11-01); the eye shows it
	// (2026-10-31), and nothing in the dialog moves.
	const hide = dialog.getByRole('button', { name: 'Hide code' });
	const before = await dialog.getByTestId('transfer-time').boundingBox();
	await expect(hide).toHaveAttribute('aria-pressed', 'true');
	await expect(dialog.getByTestId('transfer-code-hidden')).toHaveText('•••• ••••');
	await expect(dialog.getByTestId('transfer-code')).toBeHidden();
	await hide.tap();
	await expect(hide).toHaveAttribute('aria-pressed', 'false');
	await expect(dialog.getByTestId('transfer-code-hidden')).toHaveCount(0);
	await expect(dialog.getByTestId('transfer-code')).toBeVisible();
	expect(await dialog.getByTestId('transfer-time').boundingBox()).toEqual(before);
	return (await dialog.getByTestId('transfer-code').textContent())!.replace(/\s/g, '');
}

/** On Join game, types the room code and opens ⋯ > Room transfer. */
async function claim(other: Page, code: string) {
	await other.goto('/join');
	const field = other.getByRole('textbox', { name: 'Room Code' });
	await field.tap();
	await field.pressSequentially(code);
	await expect(other.getByTestId('room-preview')).toContainText('Trouble Brewing');
	await other.getByRole('button', { name: 'More ways to join' }).tap();
	await other.getByRole('menuitem', { name: 'Room transfer' }).tap();
	return other.getByRole('dialog', { name: 'Room transfer' });
}

async function typeTransferCode(other: Page, code: string) {
	// A code already there is cleared with the X first, as on any code field (typing carries
	// on from the last box), then the new one goes in whole, as a pasted code does.
	const form = other.getByTestId('transfer-claim');
	const field = form.getByRole('textbox', { name: 'Transfer code' });
	// The same "T-" stands before the boxes, and only the digits are typed (Trevor, 2026-11-16).
	await expect(form.getByText('T-', { exact: true })).toBeVisible();
	if (await field.inputValue()) await form.getByRole('button', { name: 'Clear' }).tap();
	await expect(field).toHaveValue('');
	await field.fill(code);
}

test('a Storyteller hands the room and the game to another device, and the players stay', async ({
	page,
	browser
}, testInfo) => {
	// Three devices and the whole hand-over: 15s alone, 25s beside another worker, so CI's
	// busier runners crossed the 30s default (runs 41347582481, 41247019112). No one step is
	// slow; the longest, Join game on the new device, takes about 2s.
	test.slow();
	const { board, code } = await startGame(page);
	const gameId = board.split('/').pop();

	// A player joins and is seated.
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');
	await expect(page.getByTestId('status-players')).toHaveText('1 player');
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill('Alex');
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '1');

	// The Storyteller opens Room transfer and brings the game.
	const transferCode = await openTransfer(page, board, code);
	const dialog = page.getByRole('dialog', { name: 'Room transfer' });
	await dialog.getByText('Bring this game', { exact: true }).tap();
	// No Keep storytelling switch until co-storytelling exists (Trevor, 2026-10-31).
	await expect(dialog.getByRole('checkbox', { name: 'Keep storytelling' })).toHaveCount(0);
	await expect(dialog.getByRole('checkbox', { name: 'Join room as player' })).toBeChecked();

	// The other Storyteller's device: a wrong code says so, the right one says what comes.
	const otherContext = await browser.newContext({ ...testInfo.project.use });
	// The new Storyteller's Profile name, which the old device is asked about.
	await otherContext.addInitScript(() =>
		localStorage.setItem('grim-games-room-name', JSON.stringify('Pat'))
	);
	const other = await otherContext.newPage();
	const take = await claim(other, code);
	const wrong = transferCode === '00000000' ? '11111111' : '00000000';
	await typeTransferCode(other, wrong);
	await expect(take.getByTestId('transfer-status')).toHaveText('Wrong code: 2 tries left');
	await expect(take.getByRole('button', { name: 'Take over' })).toBeDisabled();
	await typeTransferCode(other, transferCode);
	await expect(take.getByTestId('transfer-status')).toContainText('Trevor');
	await expect(take.getByTestId('transfer-status')).toContainText('1 player and the game');
	await expect(take.getByTestId('transfer-check')).toContainText('····');
	await take.getByRole('button', { name: 'Take over' }).tap();
	await expect(take.getByTestId('transfer-status')).toHaveText(
		'Waiting for the Storyteller to allow it.'
	);
	await expect(take.getByTestId('transfer-check')).toHaveText(/Match check\s*\d{4}$/);
	const check = (await take.getByTestId('transfer-check').locator('strong').textContent())!;

	// Nothing changes hands until the Storyteller's device allows it, showing the same match
	// check as the asking device (a Profile name can be anyone's).
	const ask = page.getByRole('alertdialog', { name: 'Room transfer' });
	await expect(ask).toContainText('Pat wants to take over this room as its Storyteller.');
	await expect(ask.getByTestId('transfer-ask-check')).toContainText(check);
	await ask.getByRole('button', { name: 'Confirm' }).tap();

	// The game opens on the new device, with the same seats; the old one is put out of the
	// room and joins it as a player.
	await expect(other).toHaveURL(new RegExp(`/game/${gameId}$`));
	await expect(other.locator('[data-testid="seat"][aria-label^="Seat 1: Alex"]')).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`/join/${code}$`));

	// The players never rejoined: the new Storyteller's room lists Alex in seat 1.
	await other.goto(`/game/${gameId}/room`);
	await expect(other.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(other.getByTestId('share-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);
	await other.goto(`/game/${gameId}/players`);
	await expect(
		other.getByRole('list', { name: 'Players', exact: true }).getByRole('listitem')
	).toContainText(['Alex']);
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '1');
	await phoneContext.close();
	await otherContext.close();
});

// Trevor, 2026-12-22: "someone can become" the Storyteller, before a game or during one.
test('Make Storyteller hands the game to a player, who accepts on their own phone', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const { board, code } = await startGame(page);
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');
	await expect(page.getByTestId('status-players')).toHaveText('1 player');
	await page.goto(board);
	await openPlayerSheet(page, 'Alex');
	await page.getByTestId('make-storyteller').tap();
	const sure = page.getByRole('alertdialog', { name: 'Make Storyteller' });
	await expect(sure).toContainText('Alex');
	await sure.getByRole('button', { name: 'Confirm' }).tap();

	// Their phone asks them: no code to type, and what comes with it.
	const offer = phone.getByRole('dialog', { name: 'Room transfer' });
	await expect(offer).toContainText('The Storyteller is handing this room to you.');
	await expect(offer.getByTestId('transfer-status')).toContainText('and the game');
	await offer.getByRole('button', { name: 'Take over' }).tap();

	// The same game on their phone, and the old Storyteller in the room as a player.
	await expect(phone).toHaveURL(new RegExp(`${board}$`));
	await expect(phone.locator('[data-testid="seat"]').first()).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`/join/${code}$`));
	await phoneContext.close();
});

test('a closed room transfer turns its code away, and a new game goes without the game', async ({
	page,
	browser
}, testInfo) => {
	const { board, code } = await startGame(page);
	const first = await openTransfer(page, board, code);
	const dialog = page.getByRole('dialog', { name: 'Room transfer' });
	await dialog.getByText('Join room as player', { exact: true }).tap();
	// No Stop transfer button (Trevor, 2026-10-31): closing the dialog ends the transfer.
	await expect(dialog.getByRole('button', { name: 'Stop transfer' })).toHaveCount(0);
	await expect(dialog.getByTestId('transfer-awaiting')).toHaveText('Awaiting confirmation');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();

	const otherContext = await browser.newContext({ ...testInfo.project.use });
	const other = await otherContext.newPage();
	const take = await claim(other, code);
	await typeTransferCode(other, first);
	await expect(take.getByTestId('transfer-status')).toHaveText(
		'Nobody is handing over this room right now.'
	);

	// A new transfer, without the game: the new device starts a New game in the same room.
	const second = await openTransfer(page, board, code);
	await typeTransferCode(other, second);
	await expect(take.getByTestId('transfer-status')).toContainText('and a new game');

	// Turned down: the other device is told, and can ask again with the same code.
	await take.getByRole('button', { name: 'Take over' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Room transfer' });
	await expect(ask).toContainText('Another device wants to take over this room');
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(ask).toBeHidden();
	await expect(take.getByTestId('transfer-status')).toHaveText('The Storyteller said no.');
	await take.getByRole('button', { name: 'Take over' }).tap();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(other).toHaveURL(/\/new$/);
	// The old device is put out of the room, home, since it didn't join as a player.
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByText('This room has a new Storyteller.')).toBeVisible();
	await otherContext.close();
});
