import { PLAY_BAD_BLOOD } from './main-game.ts';
import { expectInRoom, expectRoomClosed } from './player-status.ts';
import { kitesFrame, oliveFrame } from './laurels.ts';
import { openNotes, openTab, expectOnGrim, frameNames } from './tabs.ts';
import { expectNothingCovered } from './occlusion.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	addNote,
	assignNote,
	deleteNoteFromMenu,
	expectNotes,
	noteRows,
	rewriteNote,
	storedNotes
} from './notes.ts';
import { openProfile, setPlayerName, expectSettingsNamed, takeFirstSeat } from './player-name.ts';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { renderSVG } from 'uqr';
import {
	nameStoryteller,
	GAME_INFO,
	toBoard,
	chooseScript,
	modesAndRules,
	pickModes
} from './new-game.ts';
import { menuButton, goTo } from './shell.ts';
import { addChoice, setChoice } from './vote-choice.ts';
import { aimCamera, qrSrc } from './camera.ts';
import {
	closePane,
	closeTimerSheet,
	playerAction,
	playerRow,
	paneButton,
	paneIsSheet,
	openPane,
	timerControls,
	storytellerSetting
} from './players.ts';
import { playerChat } from './storyteller-chat.ts';
import { pickNumber } from './number-select.ts';
import { closeBin, dragToSeat, openBin } from './reminder-bank.ts';
import { openBoardTheme } from './theme.ts';
import { withMotion } from './motion.ts';
import { addSpecialRules } from './special-rules.ts';
import { addGameModes } from './game-mode-files.ts';
import { allYourGames } from './join-game-page.ts';

/** Olive in red: a laurel's id carries its wreath, so the room needs no download. */
const OLIVE_DEMON = oliveFrame('demon');

// Share's Players tab in a live room (07-accounts-and-multi-device.md §4.2): a phone gives its
// name, the Storyteller picks its seat, and the seat is named in the grimoire. There is no
// approval step (Trevor, 2026-10-26: "we don't approve anymore").

/**
 * Gives a spectator's phone Grim view from their ⋯ in Players (Trevor, 2026-11-16: per person;
 * 2026-12-24: harder to reach), past the choices dialog, then past the phone's promise not to spoil.
 */
async function giveGrimView(page: Page, viewer: Page, name: string) {
	const players = await playerAction(page, name, 'Grim view');
	const ask = page.getByRole('alertdialog', { name: 'Share the binder?' });
	await expect(ask).toContainText(name);
	// What goes besides the grimoire, as Share grim asks: History on, notes off.
	const choices = ask.getByTestId('share-grim-choices');
	await expect(
		choices.getByRole('checkbox', { name: 'History', includeHidden: true })
	).toBeChecked();
	await expect(
		choices.getByRole('checkbox', { name: 'Seat notes', includeHidden: true })
	).not.toBeChecked();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(playerRow(players, name).getByTestId('has-grim-view')).toBeVisible();
	// Then it changes what goes at once, for everyone with Grim view: here the Beast's bluffs.
	await playerAction(page, name, 'What’s shared');
	const live = page.getByRole('dialog', { name: 'What Grim view shares' });
	const bluffs = live.getByRole('checkbox', { name: 'Beast bluffs', includeHidden: true });
	await expect(bluffs).not.toBeChecked();
	await live.getByText('Beast bluffs', { exact: true }).tap();
	await expect(bluffs).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(live).toBeHidden();
	await closePane(page);
	// The phone turns to its Grim tab, and promises first.
	const pledge = viewer.getByRole('alertdialog', { name: 'Before you watch' });
	await expect(pledge.getByTestId('watch-pledge').getByRole('listitem')).toHaveCount(3);
	await pledge.getByRole('button', { name: 'Confirm' }).tap();
	await expect(viewer.getByTestId('grim-view-board')).toBeVisible();
}

/**
 * Opens Settings > Player from the title line's cog, where the phone's name is (plan E2;
 * Trevor 2026-10-27: one Settings everywhere).
 */
const seatSheet = openProfile;

/** Names a seat on the board, which seats the phone with that name (no seat picking). */
async function nameSeat(page: Page, number: number, name: string) {
	await page.getByRole('link', { name: 'Binder' }).tap();
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

async function startGame(page: Page, storyteller?: string, players = 8) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await pickNumber(page, 'Players', players);
	await expect(page.getByTestId('player-count')).toHaveText(String(players));
	await toBoard(page);
	if (storyteller !== undefined) await nameStoryteller(page, storyteller);
	return new URL(page.url()).pathname;
}

test("Your games shows each room's whole line on a phone, however long the Storyteller's name", async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-10-26: "I can't see all text beneath name of script" when rejoining.
	const board = await startGame(page, 'Trevor Goldsmith');
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	await phone.goto('/join-game');
	const row = phone.getByTestId('your-games').getByRole('link');
	await expect(row).toContainText('Storyteller: Trevor Goldsmith');
	// The code form names no Storyteller before a room is joined (Trevor, 2026-10-26).
	await expect(phone.getByText('Storyteller: Trevor Goldsmith', { exact: true })).toHaveCount(0);
	// Nor a settings cog: the sidebar opens Settings there (Trevor, 2026-10-29).
	await expect(phone.getByTestId('you-button')).toHaveCount(0);
	await expect(row).toContainText(String(new Date().getFullYear()));
	// No line is cut short with an ellipsis.
	const cut = await row
		.locator('.resume-line')
		.evaluateAll((lines) => lines.filter((l) => l.scrollWidth > l.clientWidth).length);
	expect(cut).toBe(0);
	await phoneContext.close();
});

test('a phone joins with a name, and the Storyteller seats it', async ({
	page,
	browser
}, testInfo) => {
	// Two pages through join, seat, rename, rejoin and a new code: about 30s on a CI tablet run.
	test.setTimeout(60_000);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	// Read the code once the room is open: before that the share code isn't the room's yet.
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	expect(code).toMatch(/^\d{6}$/);
	// The icon beside the code copies the code alone, ungrouped (Trevor, 2026-10-19).
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.getByRole('button', { name: 'Copy code' }).tap();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	// The room is one row over the script's tabs, and the You sheet takes only the name: the
	// Storyteller seats each player (Trevor, 2026-10-25: "only player interaction should be what
	// name shows up").
	await expectInRoom(phone);
	const sheet = await seatSheet(phone);
	await expect(sheet.getByRole('radio', { name: /^Seat / })).toHaveCount(0);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expectInRoom(phone);
	await expectSettingsNamed(phone, 'Alex');
	// A phone with a seat to pick lands on its Grim, where seats are picked (Trevor,
	// 2026-11-16; a seated phone still lands on the script, 2026-10-23).
	await expectOnGrim(phone);
	// In a room, Share script hands on the room, as the board's does (Trevor, 2026-10-23).
	await phone.getByRole('button', { name: 'Share script' }).tap();
	const passOn = phone.getByRole('dialog', { name: 'Share', exact: true });
	await expect(passOn.getByTestId('share-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);
	await expect(passOn.getByTestId('share-url')).toHaveValue(new RegExp(`/join/${code}#pick$`));
	await phone.keyboard.press('Escape');
	await expect(passOn).toBeHidden();

	// The phone is listed with no seat straight away. There is no seat picking (Trevor,
	// 2026-10-26): naming a seat on the board with the phone's name seats it.
	// Players, not Share, lists who is in the room (Trevor, 2026-10-29).
	await page.goto(`${board}/players`);
	// A spectator until seated, then a player (Trevor, 2026-11-03): either list.
	const alex = page.getByTestId('room-player').filter({ hasText: 'Alex' });
	await expect(alex).toContainText(/Alex\s*No seat/);
	// The phone is a symbol, not words (Trevor, 2026-10-30).
	await expect(alex.getByTestId('room-player-phone')).toHaveAttribute('data-phone', 'here');
	await expect(alex.getByRole('img', { name: 'Device: Here' })).toBeVisible();
	// The avatar opens the player's profile, as on the board (Trevor, 2026-10-29).
	await alex.getByTestId('sheet-avatar').tap();
	const profile = page.getByRole('dialog', { name: 'Alex', exact: true });
	await expect(profile.getByTestId('player-profile')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(profile).toBeHidden();
	await nameSeat(page, 3, 'Alex');

	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');
	await expectSettingsNamed(phone, 'Alex');
	await openTab(phone, 'Grim');
	await expect(phone.getByTestId('grim-seat').nth(2)).toHaveAttribute(
		'aria-label',
		/^Seat 3: Alex/
	);
	// A seated player's new name goes on their seat, with no approval either.
	await seatSheet(phone);
	await setPlayerName(phone, 'Alex K');
	await phone.keyboard.press('Escape');
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');
	await expectSettingsNamed(phone, 'Alex K');
	await page.goto(`${board}/players`);
	await expect(alex).toContainText('Alex K');
	await expect(alex).not.toContainText('No seat');
	await expect(alex.getByTestId('room-player-phone')).toHaveAttribute('data-phone', 'here');

	// Coming back (Trevor, 2026-10-19: "it booted me out like I had not joined it yet"): Join
	// game lists the room, and opening it shows the seat this phone already has. It is listed
	// as played, not with the games this phone is storytelling (Trevor, 2026-10-28).
	await phone.goto('/join-game');
	const recent = phone.getByTestId('your-games').getByRole('link');
	await expect(recent).toHaveCount(1);
	await expect(recent).toContainText('First Round');
	await expect(recent).toContainText('Player');
	// When this phone last opened it.
	await expect(recent).toContainText(String(new Date().getFullYear()));
	await recent.tap();
	await expect(phone).toHaveURL(new RegExp(`/join/${code}$`));
	// A phone with a seat opens on the script.
	await expect(phone.getByRole('tab', { name: 'Script', exact: true })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');
	await expectSettingsNamed(phone, 'Alex K');
	const again = await seatSheet(phone);
	await expect(again.getByTestId('player-name')).toHaveText('Alex K');
	await again.getByRole('button', { name: 'Edit your name' }).tap();
	const modal = phone.getByRole('dialog', { name: 'Your name' });
	await expect(modal.getByRole('textbox', { name: 'Your name' })).toHaveValue('Alex K');
	await expect(modal.getByRole('button', { name: 'Save' })).toBeDisabled();
	await modal.getByRole('button', { name: 'Cancel' }).tap();
	await phone.keyboard.press('Escape');

	// Seating, and the new name, named the seat on the board, as ordinary changes.
	await page.getByRole('link', { name: 'Binder' }).tap();
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 3: Alex K"]')).toBeVisible();

	// Beside the code: connected, with who is in the room (Trevor, 2026-10-20; 2026-10-31).
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toContainText(
		'Connected'
	);
	await expect(page.getByTestId('status-players')).toHaveText('1 player');
	// New code deletes the old room, sending the phone back to the code form.
	await page.getByRole('button', { name: 'New code' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Make a new code?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expectRoomClosed(phone, code);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	await expect(page.getByTestId('share-code')).not.toHaveText(code.replace(/^(\d{3})/, '$1 '));
	// A closed room leaves the list.
	await phone.goto('/join-game');
	await expect(phone.getByTestId('your-games')).toHaveCount(0);
	await phoneContext.close();
});

test('a room closed while the phone was away is not in Your games', async ({ page }) => {
	// Trevor, 2026-10-29: a closed game is removed; what happened in it is in History.
	await page.addInitScript(() =>
		localStorage.setItem(
			'grim-games:room-recent',
			JSON.stringify([{ code: '000001', script: 'First Round', at: Date.now() }])
		)
	);
	await page.goto('/join-game');
	// Looked up and found closed, it is forgotten and leaves the list.
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('grim-games:room-recent')))
		.toBe('[]');
	await expect(page.getByTestId('your-games')).toHaveCount(0);
});

test('End game keeps the room open and tells its phones the game is over', async ({
	page,
	browser
}, testInfo) => {
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	const status = phone.getByTestId('join-status');
	await expectInRoom(phone);

	await page.goto(board);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Good won');
	// The room stays open, for what comes after, and the phone sees the end as the board does.
	await expect(status).toHaveText('Game over: Good won');
	await expect(phone.getByRole('alert')).toHaveCount(0);
	// A phone coming back still sees it.
	await phone.reload();
	await expect(status).toHaveText('Game over: Good won');

	// Reopening the game runs it again for the phones too.
	await paneButton(page, 'Session', 'Reopen game');
	await page
		.getByRole('alertdialog', { name: 'Reopen game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expectInRoom(phone);
	await phoneContext.close();
});

test("a player's other tabs still open when the Storyteller takes History away", async ({
	page,
	browser
}, testInfo) => {
	// A tab that went after it had been opened once left every other tab dead (kept-tabs.ts).
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	const opens = async (names: string[]) => {
		for (const name of names) {
			await openTab(phone, name);
			await expect(phone.getByRole('tab', { name, exact: true })).toHaveAttribute(
				'aria-selected',
				'true'
			);
			await expect(phone.getByRole('tabpanel', { name, exact: true })).toBeVisible();
		}
	};
	await opens(['History', 'Night']);

	await page.goto(board);
	await storytellerSetting(page, 'Show History to players');
	await expect(phone.getByRole('tab', { name: 'History', exact: true })).toHaveCount(0);
	await opens(['Script', 'Night', 'Script']);

	// Turned on again, it opens as before.
	await storytellerSetting(page, 'Show History to players');
	await expect(phone.getByRole('tab', { name: 'History', exact: true })).toBeVisible();
	await opens(['History', 'Script']);
	await phoneContext.close();
});

test('the Storyteller can close the room from Session, which sends every phone out', async ({
	page,
	browser
}, testInfo) => {
	// Three devices: CI's runners take near 30 seconds.
	test.setTimeout(60_000);
	// Trevor, 2026-12-24: "Needs to be a way to close a room from session", at any time.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	// Another device follows the game from its player screen.
	const playerContext = await browser.newContext({ ...testInfo.project.use });
	const player = await playerContext.newPage();
	await player.goto(`/join/${code}`);
	await expectInRoom(player);
	await player.goto('/play');
	await expectInRoom(player);

	await page.goto(board);
	let menu = await openPane(page, 'Session');
	await menu.getByRole('button', { name: 'Close room' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Close the room?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	for (const device of [phone, player]) await expectRoomClosed(device, code);
	// The room is gone: its code opens nothing, and the menu has no Close room.
	await phone.goto(`/join/${code}`);
	await expect(phone.getByRole('alert')).toHaveText('That room is closed, or the code is wrong.');
	// The game goes on here without it.
	menu = await openPane(page, 'Session');
	await expect(menu.getByRole('button', { name: 'End game' })).toBeVisible();
	await expect(menu.getByRole('button', { name: 'Close room' })).toHaveCount(0);
	await playerContext.close();
	await phoneContext.close();
});

test('after End game a phone rates the game in half stars and sends accolades', async ({
	page,
	browser
}, testInfo) => {
	// Two devices through a whole game and its end: CI's runners take near 30 seconds.
	test.setTimeout(60_000);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	const status = phone.getByTestId('join-status');
	await expectInRoom(phone);
	// Hidden until the game is over.
	const rate = phone.getByRole('button', { name: /Rate this game/ });
	await expect(rate).toHaveCount(0);

	await page.goto(board);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(status).toHaveText('Game over: Good won');

	await rate.tap();
	const sheet = phone.getByRole('dialog', { name: 'Game over' });
	const send = sheet.getByRole('button', { name: 'Send' });
	await expect(send).toBeDisabled();
	// A second tap on the same star takes off half.
	await sheet.getByRole('button', { name: 'Star 4' }).tap();
	await sheet.getByRole('button', { name: 'Star 4' }).tap();
	await expect(sheet.getByTestId('feedback-rating')).toHaveText('3.5 of 5');
	// Someone else acting in the room meanwhile keeps what is being entered (Trevor's playtest,
	// 2026-10-25: a rating vanished while the table rated at once).
	const otherContext = await browser.newContext({ ...testInfo.project.use });
	const other = await otherContext.newPage();
	await other.goto(`/join/${code}`);
	await expect(other.getByTestId('join-status')).toHaveText('Game over: Good won');
	await other.getByRole('button', { name: /Rate this game/ }).tap();
	const otherSheet = other.getByRole('dialog', { name: 'Game over' });
	await otherSheet.getByRole('button', { name: 'Star 2' }).tap();
	await otherSheet.getByRole('button', { name: 'Send' }).tap();
	await expect(otherSheet).toHaveCount(0);
	await otherContext.close();
	await expect(sheet.getByTestId('feedback-rating')).toHaveText('3.5 of 5');
	await sheet.getByRole('button', { name: /Great pacing/ }).tap();
	await expect(sheet.getByRole('button', { name: /Great pacing/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(sheet.getByRole('checkbox', { name: 'Anonymous' })).toBeChecked();
	await sheet.getByRole('textbox', { name: 'Comment' }).fill('A great night.');
	await send.tap();
	await expect(sheet).toHaveCount(0);
	// The room keeps what this phone sent, so it opens as sent, after a reload too.
	await phone.reload();
	await rate.tap();
	await expect(sheet.getByTestId('feedback-rating')).toHaveText('3.5 of 5');
	await expect(sheet.getByRole('textbox', { name: 'Comment' })).toHaveValue('A great night.');
	await expect(sheet.getByRole('button', { name: /Great pacing/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await phoneContext.close();

	// The Storyteller reads it from the ended game's menu; it is saved with the game on this
	// device, so it is still there after a reload (Trevor, 2026-10-25).
	// The dialog's: beside the board, More's Session shows the same feedback.
	const feedback = page
		.getByRole('dialog', { name: 'Player feedback' })
		.getByTestId('game-feedback');
	async function openFeedback() {
		await page.getByTestId('game-over').tap();
		await page.getByRole('menuitem', { name: 'Player feedback' }).tap();
		await expect(feedback).toBeVisible();
	}
	await openFeedback();
	// 3.5 and 2 average to 2.75, shown to the half star.
	await expect(feedback.getByTestId('feedback-average')).toHaveText('3 of 5 from 2 rated');
	await expect(feedback.getByTestId('feedback-accolade-counts')).toContainText('Great pacing × 1');
	const entries = feedback.getByTestId('feedback-entry');
	await expect(entries).toHaveCount(2);
	const entry = entries.filter({ hasText: 'A great night.' });
	await expect(entry).toContainText('Anonymous');
	await expect(entry).toContainText('3.5 of 5');
	await page.reload();
	await openFeedback();
	await expect(entries).toHaveCount(2);
	await expect(entry).toHaveCount(1);

	// The feedback stays with the script too (Trevor, 2026-10-20): History's Scripts table
	// rates First Round from its games, and the rating opens their feedback.
	await page.goto('/history');
	await page.getByRole('tab', { name: 'Stats' }).tap();
	// The game's own stats (Trevor, 2026-12-18): its name in By game picks it.
	await page
		.getByTestId('history-games')
		.getByRole('button', { name: 'Last Orders', exact: true })
		.tap();
	const scripts = page.getByTestId('history-scripts');
	const rating = scripts.getByRole('button', { name: '3 of 5' });
	await rating.tap();
	const scriptSheet = page.getByRole('dialog', { name: 'Player feedback on First Round' });
	await expect(scriptSheet.getByTestId('feedback-average')).toHaveText('3 of 5 from 2 rated');
	await expect(scriptSheet.getByTestId('feedback-entry')).toHaveCount(2);
});

test('after End game stars over the board ask how the game was, until closed or sent', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(60_000);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const contexts = await Promise.all(
		[0, 1].map(() => browser.newContext({ ...testInfo.project.use }))
	);
	const [phone, other] = await Promise.all(
		contexts.map(async (context) => {
			const joined = await context.newPage();
			await joined.goto(`/join/${code}`);
			await expectInRoom(joined);
			return joined;
		})
	);
	const card = phone.getByTestId('rate-card');
	await expect(card).toHaveCount(0);
	const grim = phone.getByTestId('player-grim');
	const before = await grim.boundingBox();

	await page.goto(board);
	await expect(page.getByTestId('feedback-count')).toHaveCount(0);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();

	// It floats: the screen under it keeps its place.
	await expect(card).toBeVisible();
	expect(await grim.boundingBox()).toEqual(before);
	// Over the board, not the pane under it on an upright tablet.
	const over = (await grim.boundingBox())!;
	const box = (await card.boundingBox())!;
	expect(box.y).toBeGreaterThan(over.y);
	expect(box.y + box.height).toBeLessThan(over.y + over.height);
	// A star opens the sheet with that rating in; closed without sending, the stars are back.
	await card.getByRole('button', { name: 'Star 4' }).tap();
	const sheet = phone.getByRole('dialog', { name: 'Game over' });
	await expect(sheet.getByTestId('feedback-rating')).toHaveText('4 of 5');
	await expect(card).toHaveCount(0);
	await phone.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await card.getByRole('button', { name: 'Star 5' }).tap();
	await expect(sheet.getByTestId('feedback-rating')).toHaveText('5 of 5');
	await sheet.getByRole('button', { name: 'Send' }).tap();
	await expect(sheet).toHaveCount(0);
	await expect(card).toHaveCount(0);

	// Closed, it stays closed after a reload, and the status box still opens the sheet.
	const otherCard = other.getByTestId('rate-card');
	await otherCard.getByRole('button', { name: 'Close' }).tap();
	await expect(otherCard).toHaveCount(0);
	await other.reload();
	await expect(other.getByRole('button', { name: /Rate this game/ })).toBeVisible();
	await expect(otherCard).toHaveCount(0);

	// The Storyteller's Game over counts who has answered.
	await expect(page.getByTestId('feedback-count')).toHaveText('1');
	await page.getByTestId('game-over').tap();
	await expect(page.getByRole('menuitem', { name: /^Player feedback\s*1$/ })).toBeVisible();
	await Promise.all(contexts.map((context) => context.close()));
});

test('after End game the Storyteller shares the finished grimoire with the room', async ({
	page,
	browser
}, testInfo) => {
	// Two devices through a whole game and its end: CI's runners take near 30 seconds.
	test.setTimeout(60_000);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	const status = phone.getByTestId('join-status');
	await expectInRoom(phone);
	// Not there during the game, where it would do nothing (Trevor, 2026-10-25).
	await openTab(phone, 'Grim');
	const finalSwitch = phone.getByRole('checkbox', { name: 'Final binder' });
	await expect(phone.getByTestId('player-grim')).toBeVisible();
	await expect(finalSwitch).toHaveCount(0);
	// Share grim isn't on Share (Trevor, 2026-10-31: "totally misplaced"), nor in ⋯ until the
	// game is over.
	await expect(page.getByRole('button', { name: 'Share grim' })).toHaveCount(0);

	await page.goto(board);
	const menu = await openPane(page, 'Session');
	await expect(menu.getByTestId('menu-share-grim')).toHaveCount(0);
	await menu.getByRole('button', { name: 'End game' }).tap();
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Evil', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(status).toHaveText('Game over: Evil won');

	// Not on End game: Game over, in the day timer's place, offers Share grim once the game is
	// over (Trevor, 2026-11-15), with its own icon, and asks what goes with it: History on,
	// the notes and Beast bluffs off. Reopen game and New game stay in the pane only.
	const seats = await page.getByTestId('seat').count();
	await openPane(page, 'Session');
	await expect(menu.getByRole('button', { name: 'Reopen game' })).toBeVisible();
	await expect(menu.getByRole('button', { name: /Share grim|Export game/ })).toHaveCount(0);
	// Player feedback is under Session once the game is over (Trevor, 2026-11-19).
	await expect(menu.getByRole('button', { name: /^Player feedback/ })).toBeVisible();
	await closePane(page);
	await page.getByTestId('game-over').tap();
	await expect(page.getByRole('menuitem')).toHaveText([
		'Share grim',
		'Export game',
		'Player feedback'
	]);
	await page.getByRole('menuitem', { name: 'Share grim' }).tap();
	const share = page.getByRole('alertdialog', { name: 'Share the binder?' });
	await expect(share.getByRole('checkbox', { name: 'History' })).toBeChecked();
	await expect(share.getByRole('checkbox', { name: 'Seat notes' })).not.toBeChecked();
	await expect(share.getByRole('checkbox', { name: 'Game notes' })).not.toBeChecked();
	await expect(share.getByRole('checkbox', { name: 'Beast bluffs' })).not.toBeChecked();
	await share.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// Once sent it reads Shared grim, to change what went (Trevor, 2026-11-16, option B).
	await page.getByTestId('game-over').tap();
	await expect(page.getByRole('menuitem')).toHaveText([
		'Shared grim',
		'Export game',
		'Player feedback'
	]);
	await page.keyboard.press('Escape');
	// The phone shows it over its Grim tab, full screen (Trevor, 2026-11-15): the whole board,
	// every seat, with no Storyteller's toolbar; the town and its guesses stay under it.
	const finalDialog = phone.getByRole('dialog', { name: 'Final binder' });
	const final = finalDialog.getByTestId('final-grimoire');
	await expect(final.getByTestId('seat')).toHaveCount(seats);
	await expect(final.getByTestId('view-only')).toHaveCount(0);
	await expect(final.getByTestId('history-strip')).toBeVisible();
	// Nothing is secret once the game is over.
	await expect(final.getByTestId('fair-play')).toHaveCount(0);
	// The same as the Storyteller's own board shows it on a phone.
	await expectNothingCovered(phone, final);
	// Its close puts the town back, guesses and all; the switch opens it again.
	await finalDialog.getByRole('button', { name: 'Close' }).first().tap();
	await expect(finalDialog).toHaveCount(0);
	await expect(phone.getByTestId('player-grim')).toBeVisible();
	await expect(finalSwitch).not.toBeChecked();
	await phone.getByText('Final binder', { exact: true }).tap();
	await expect(final.getByTestId('seat')).toHaveCount(seats);
	// A phone coming back still has it, on the Grim tab.
	await phone.reload();
	await expect(final.getByTestId('seat')).toHaveCount(seats);
	await finalDialog.getByRole('button', { name: 'Close' }).first().tap();
	await expect(finalDialog).toHaveCount(0);
	await expectOnGrim(phone);

	// The Storyteller's player view shows the end as phones do (Trevor, 2026-10-30).
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const view = page.getByTestId('script-scroll');
	await expect(view.getByTestId('join-status')).toHaveText('Game over: Evil won');
	// Its grim is the game screen's board, so the final grimoire shows at once.
	const viewFinal = page.getByRole('dialog', { name: 'Final binder' });
	await expect(viewFinal.getByTestId('final-grimoire').getByTestId('seat')).toHaveCount(seats);
	await expectNothingCovered(page, viewFinal.getByTestId('final-grimoire'));
	// Escape closes the grimoire first, then the player view.
	await page.keyboard.press('Escape');
	await expect(viewFinal).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(view).toBeHidden();

	// Shared grim changes what the phones have at once, and can stop sharing (Trevor,
	// 2026-11-16: "allow for letting more or less"; option B).
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: 'Shared grim' }).tap();
	const shared = page.getByRole('dialog', { name: 'Shared grim' });
	const withRoom = shared.getByRole('checkbox', { name: 'Shared with the room' });
	await expect(withRoom).toBeChecked();
	await expect(shared.getByRole('checkbox', { name: 'History' })).toBeChecked();
	await shared.getByText('History', { exact: true }).tap();
	await expect(shared.getByRole('checkbox', { name: 'History' })).not.toBeChecked();
	await phone.getByText('Final binder', { exact: true }).tap();
	await expect(final.getByTestId('seat')).toHaveCount(seats);
	// Only how it ended: nothing to step back through.
	await expect(final.getByRole('button', { name: 'Previous change' })).toBeDisabled();
	// Off takes it off the phone, and on sends it again.
	await shared.getByText('Shared with the room', { exact: true }).tap();
	await expect(withRoom).not.toBeChecked();
	await expect(finalDialog).toHaveCount(0);
	await expect(finalSwitch).toHaveCount(0);
	await expect(phone.getByTestId('player-grim')).toBeVisible();
	await shared.getByText('Shared with the room', { exact: true }).tap();
	await expect(withRoom).toBeChecked();
	// It opens on the phone again, as when first shared.
	await expect(final.getByTestId('seat')).toHaveCount(seats);
	await finalDialog.getByRole('button', { name: 'Close' }).first().tap();
	await expect(finalDialog).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(shared).toBeHidden();

	// Reopening the game makes the grimoire private again.
	await paneButton(page, 'Session', 'Reopen game');
	await page
		.getByRole('alertdialog', { name: 'Reopen game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expectInRoom(phone);
	await expect(final).toHaveCount(0);
	await expect(finalSwitch).toHaveCount(0);
	await phoneContext.close();
});

test('Share grim after End game lets each phone step through the History in the final grimoire', async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-24): "on game end, storyteller should be given option to push the final
	// grim to the players", and "players should individually be able to scroll through the
	// history".
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);

	// One change to step back over: seat 1 is executed.
	await page.goto(board);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await expect(end.getByRole('checkbox')).toHaveCount(0);
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// Share grim is on Game over once the game is over, not on End game (Trevor, 2026-11-15).
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: 'Share grim' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Share the binder?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();

	// The finished board opens over the phone's Grim tab with its History.
	const final = phone.getByRole('dialog', { name: 'Final binder' }).getByTestId('final-grimoire');
	const steps = final.getByTestId('history-strip');
	await expect(steps).toBeVisible();
	const count = steps.locator('.count');
	const last = await count.textContent();
	await steps.getByRole('button', { name: 'Previous change' }).tap();
	await expect(count).not.toHaveText(last!);
	// Only on that phone: the Storyteller's board stays at the end.
	await expect(page.getByTestId('history-strip').locator('.count')).toHaveText(last!);

	// Closed, the player's History tells the whole game, won by whom (Trevor, 2026-12-23).
	await phone.keyboard.press('Escape');
	await expect(final).toBeHidden();
	await openTab(phone, 'History');
	await expect(phone.getByTestId('game-story').getByTestId('history-ended')).toContainText(
		'Good won'
	);
	await phoneContext.close();
});

test("a game played on a phone is in that phone's own History, with its story", async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-12-23, picked every history improvement: the games someone joined as a player,
	// not only the ones they ran.
	// A whole game, its grimoire shared, and three visits to History.
	test.setTimeout(90_000);
	const board = await startGame(page, 'Robin');
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expectInRoom(phone);
	await takeFirstSeat(phone, 'Ana');

	// Nothing is kept while the game goes on.
	const history = await phoneContext.newPage();
	await history.goto('/history');
	await expect(
		history.getByRole('radio', { name: 'As Storyteller', includeHidden: true })
	).toBeChecked();

	await page.goto(board);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: /^Character for / })
		.getByRole('button', { name: 'Barkeep', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(phone.getByTestId('join-status')).toHaveText('Game over: Good won');

	// With no games of their own to run, History opens on the games they played in.
	const row = history.getByTestId('played-game');
	await expect(async () => {
		await history.reload();
		await expect(row).toHaveCount(1, { timeout: 2_000 });
	}).toPass();
	await expect(row).toContainText('First Round');
	await expect(row).toContainText(/(Good|You) won/);
	await expect(row).toContainText('Robin');

	// Once the grimoire is shared, the row knows who they were and opens to the whole story.
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: 'Share grim' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Share the binder?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(phone.getByRole('dialog', { name: 'Final binder' })).toBeVisible();
	await expect(async () => {
		await history.reload();
		await expect(row).toContainText('You won', { timeout: 2_000 });
	}).toPass();
	await expect(row).toContainText('Barkeep');
	await row
		.getByRole('button', { name: /First Round/ })
		.first()
		.tap();
	const story = history.getByRole('dialog', { name: 'First Round' });
	await expect(story.getByTestId('game-story').getByTestId('history-ended')).toContainText(
		'Good won'
	);
	await history.keyboard.press('Escape');

	// How often they won is on the other tab (Trevor, 2026-12-28).
	await history.getByRole('tab', { name: 'Stats' }).tap();
	await expect(history.getByTestId('played-summary')).toContainText(/You won\s*1\s*\(100%\)/);
	await expect(history.getByTestId('play-characters')).toContainText('Barkeep');
	await expect(history.getByTestId('play-scripts')).toContainText('First Round');
	await history.getByRole('tab', { name: 'Games' }).tap();

	// Deleted from this phone, with a question first.
	await row.getByRole('button', { name: /^Delete/ }).tap();
	await history
		.getByRole('alertdialog', { name: 'Delete this game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(row).toHaveCount(0);
	await phoneContext.close();
});

test('after a game the room votes on the next script, and the next game opens in it', async ({
	page,
	browser
}, testInfo) => {
	// A whole game, then the vote with each of its controls (Trevor, 2026-10-26).
	test.setTimeout(120_000);
	// Trevor, 2026-10-20 (plan R1): the same room for the next game, a script vote by single
	// choice, multiple choice or ranking, and "Storyteller is choosing a script" meanwhile.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	const status = phone.getByTestId('join-status');
	await expectInRoom(phone);

	await page.goto(board);
	await paneButton(page, 'Session', 'End game');
	await page
		.getByRole('alertdialog', { name: 'End game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(status).toHaveText('Game over');
	const rate = phone.getByRole('button', { name: /Rate this game/ });
	await expect(rate).toBeVisible();

	await page.goto('/new-game');
	await expect(status).toHaveText('The Storyteller is choosing a script.');
	// The game that ended can still be rated while the next script is chosen (Trevor,
	// 2026-12-03: "Storyteller ended game and was picking a new script but I couldn't rate
	// them").
	await rate.tap();
	const rating = phone.getByRole('dialog', { name: 'Game over' });
	await rating.getByRole('button', { name: 'Star 4' }).tap();
	await rating.getByRole('button', { name: 'Send' }).tap();
	await expect(rating).toHaveCount(0);
	await rate.tap();
	await expect(rating.getByTestId('feedback-rating')).toHaveText('4 of 5');
	await rating.getByRole('button', { name: 'Close' }).tap();
	await expect(rating).toHaveCount(0);
	// Its own screen (Trevor, 2026-10-26: "voting should be its own screen. Not a popup").
	await page.getByRole('link', { name: 'Room vote' }).tap();
	await expect(page).toHaveURL(/\/room-vote$/);
	const sheet = page.getByRole('main');
	// One title, what is voted on as its byline (Trevor, 2026-12-18).
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Room vote');
	await expect(sheet.getByRole('heading', { level: 2, name: /^Vote on/ })).toHaveCount(0);
	await expect(sheet.getByText('Vote on the next game', { exact: true })).toBeVisible();
	// Each choice is made in a dialog (plan M33), its script found with New game's own
	// controls (Trevor, 2026-10-23); any number of them (2026-10-23: "should not be limited
	// to 2 or 3"). Open vote waits for two.
	const slots = sheet.getByTestId('script-vote-slots').getByRole('listitem');
	await expect(slots).toHaveCount(0);
	// The room's code from before the vote opens, so players can join first; on a tablet it
	// is in a column of its own beside the scripts (Trevor, 2026-10-23).
	const joinCode = sheet.getByTestId('share-code');
	await expect(joinCode).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);
	if (testInfo.project.name === 'tablet') {
		const slotsBox = (await sheet.getByTestId('vote-new-choice').boundingBox())!;
		const codeBox = (await joinCode.boundingBox())!;
		expect(codeBox.x).toBeGreaterThan(slotsBox.x + slotsBox.width);
	}
	await addChoice(page);
	await expect(sheet.getByRole('button', { name: 'Open vote' })).toBeDisabled();
	await addChoice(page, { script: 'Bad Blood' });
	await addChoice(page, { script: 'Loose Talk' });
	await expect(slots).toHaveText([
		/^1\s*First Round\s*$/,
		/^2\s*Bad Blood\s*$/,
		/^3\s*Loose Talk\s*$/
	]);
	await sheet.getByRole('button', { name: 'Remove Loose Talk' }).tap();
	await expect(slots).toHaveCount(2);
	await sheet.getByRole('combobox', { name: 'How players vote' }).tap();
	await page.getByRole('option', { name: 'Ranked' }).tap();
	// A time limit (Trevor, 2026-10-23); the room stops taking ballots when it runs out.
	await sheet.getByRole('combobox', { name: 'Time limit' }).tap();
	await page.getByRole('option', { name: '2 min' }).tap();
	await sheet.getByRole('button', { name: 'Open vote' }).tap();
	await expect(sheet.getByTestId('script-vote-count')).toHaveText('Voted: 0 of 1');
	await expect(sheet.getByTestId('script-vote-time')).toHaveText(/^Time left: [12]:\d\d$/);
	// The room's code stays on the vote, for players not in the room yet (Trevor, 2026-10-23).
	await expect(sheet.getByTestId('share-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);

	// The phone ranks them, then votes (Trevor, 2026-10-26: "I chose my choices but can't
	// vote, change, or review details"); nothing is sent until Vote.
	const ballot = phone.getByTestId('ballot-screen');
	await expect(ballot.getByText('Put the scripts in order, favourite first.')).toBeVisible();
	await expect(ballot.getByTestId('script-vote-time')).toHaveText(/^Time left: [12]:\d\d$/);
	const vote = ballot.getByRole('button', { name: 'Vote', exact: true });
	await expect(vote).toBeDisabled();
	await ballot.locator('[aria-pressed]').filter({ hasText: 'First Round' }).tap();
	await ballot.locator('[aria-pressed]').filter({ hasText: 'Bad Blood' }).tap();
	await expect(sheet.getByTestId('script-vote-count')).toHaveText('Voted: 0 of 1');
	// Rearranged: a ranking lists its order, and each placed script moves up or down.
	const rows = ballot.getByTestId('script-ballot').getByRole('listitem');
	await expect(rows).toHaveText([/^1\s*First Round/, /^2\s*Bad Blood/]);
	await expect(ballot.getByRole('button', { name: 'Move First Round up' })).toBeDisabled();
	await ballot.getByRole('button', { name: 'Move Bad Blood up' }).tap();
	await expect(rows).toHaveText([/^1\s*Bad Blood/, /^2\s*First Round/]);
	await vote.tap();
	await expect(sheet.getByTestId('script-vote-count')).toHaveText('Voted: 1 of 1');
	const change = ballot.getByRole('button', { name: 'Change vote' });
	await expect(change).toBeDisabled();
	// A ranking is an instant runoff (Trevor, 2026-10-26): a majority of first choices wins.
	const results = sheet.getByTestId('script-vote-results').getByRole('listitem');
	await expect(results.filter({ hasText: 'Bad Blood' })).toContainText('Winner · Votes: 1');
	await expect(results.filter({ hasText: 'First Round' })).toContainText('Votes: 0');

	// Each script's details: its author and characters.
	await ballot.getByRole('button', { name: 'Details of Bad Blood' }).tap();
	const details = phone.getByRole('dialog', { name: 'Script details' });
	await expect(details.getByTestId('script-details-name')).toHaveText('Bad Blood');
	await expect(details.getByText('Wildheart')).toBeVisible();
	await expect(details.getByTestId('script-characters')).toContainText('Godparent');
	// Shared from here too (Trevor, 2026-12-03: "There is no share script button when voting
	// on a script"), by the link the Storyteller's device sent with it.
	await details.getByRole('button', { name: 'Share script' }).tap();
	const shareScreen = phone.getByRole('dialog', { name: 'Share', exact: true });
	await expect(shareScreen.getByTestId('share-url')).toHaveValue(/\/play#c=\d{6}$/);
	await phone.keyboard.press('Escape');
	await expect(shareScreen).toHaveCount(0);
	await details.getByRole('button', { name: 'Close' }).tap();
	await expect(details).toHaveCount(0);
	await expect(ballot).toBeVisible();

	// Backing out takes the ballot back; voting again puts it in.
	await ballot.getByRole('button', { name: 'Withdraw vote' }).tap();
	await expect(sheet.getByTestId('script-vote-count')).toHaveText('Voted: 0 of 1');
	await expect(ballot.getByRole('button', { name: 'Withdraw vote' })).toBeDisabled();
	await ballot.locator('[aria-pressed]').filter({ hasText: 'Bad Blood' }).tap();
	await vote.tap();
	await expect(sheet.getByTestId('script-vote-count')).toHaveText('Voted: 1 of 1');

	// The Storyteller lets players see the count (Trevor, 2026-10-26): the same live stats on
	// both, with who has voted but never what they chose.
	await expect(ballot.getByTestId('vote-stats')).toHaveCount(0);
	await sheet.getByText('Players see the count', { exact: true }).tap();
	const shared = ballot.getByTestId('vote-stats');
	await expect(
		shared.getByRole('listitem').filter({ hasText: 'Bad Blood' }).getByTestId('vote-count')
	).toHaveText('Winner · Votes: 1');
	await expect(shared.getByTestId('script-vote-count')).toHaveText('Voted: 1 of 1');
	await expect(shared.getByTestId('vote-people')).toContainText('Voted');
	await expect(sheet.getByTestId('vote-people')).toContainText('Voted');
	// The runoff's rounds, one by one.
	await sheet.getByRole('button', { name: 'Rounds' }).tap();
	const rounds = page.getByRole('dialog', { name: 'Rounds' });
	await expect(rounds.getByTestId('vote-rounds')).toContainText('Round 1');
	await expect(rounds.getByTestId('vote-rounds')).toContainText('Bad Blood has more than half.');
	await rounds.getByRole('button', { name: 'Close' }).tap();

	// While the vote is open the ballot is the phone's screen, in place of the tabs.
	await expect(phone.getByRole('tab', { name: 'Script', exact: true })).toHaveCount(0);

	// No Play while the vote is open (Trevor, 2026-10-26).
	await expect(results.getByRole('button', { name: 'Play' })).toHaveCount(0);

	// One button ends it (Trevor, 2026-10-26: "duplicative end vote and close vote"), at once
	// (2026-10-30: "End vote should end vote. No 15 second delay"), then it is New vote.
	await sheet.getByRole('button', { name: 'End vote' }).tap();
	await expect(sheet.getByRole('button', { name: 'New vote' })).toBeVisible({ timeout: 3000 });
	await expect(sheet.getByRole('button', { name: 'Close vote' })).toHaveCount(0);
	await expect(ballot.getByTestId('script-vote-time')).toHaveText('Voting has closed.');

	// Playing the winner closes the vote and chooses it on New game.
	await results.filter({ hasText: 'Bad Blood' }).getByRole('button', { name: 'Play' }).tap();
	await expect(ballot).toHaveCount(0);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	// The same room carries the next game: its script, and seats to ask for again.
	await expectInRoom(phone);
	await expect(phone.getByRole('heading', { name: 'Bad Blood', level: 1 })).toBeVisible();
	await phoneContext.close();
});

test('after a game the room vote runs over the board, without leaving the game screen', async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-11-01 (plan J43): a room vote after the game "should not require leaving the
	// game screen in order to facilitate it".
	test.setTimeout(90_000);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	const status = phone.getByTestId('join-status');
	await expectInRoom(phone);

	await page.goto(board);
	await paneButton(page, 'Session', 'End game');
	await page
		.getByRole('alertdialog', { name: 'End game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(status).toHaveText('Game over');

	// From New game's own Room vote; the pane has no item for it (Trevor, 2026-11-15: it
	// "is already in the new game area").
	const session = await openPane(page, 'Session');
	await expect(session.getByRole('button', { name: 'Room vote' })).toHaveCount(0);
	await session.getByRole('button', { name: 'New game' }).tap();
	const newGame = page.getByRole('dialog', { name: 'New game' });
	const roomVote = newGame.getByRole('button', { name: 'Room vote' });
	await roomVote.tap();
	const sheet = page.getByRole('dialog', { name: 'Room vote' });
	await expect(sheet.getByText('Vote on the next game', { exact: true })).toBeVisible();
	// Still the game screen, with the room's code for the table and no Back (X closes it).
	await expect(page).toHaveURL(new RegExp(`${board}$`));
	await expect(sheet.getByTestId('share-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);
	await expect(sheet.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);
	await expect(status).toHaveText('The Storyteller is choosing a script.');

	await addChoice(page);
	await addChoice(page, { script: 'Bad Blood' });
	await sheet.getByRole('button', { name: 'Open vote' }).tap();

	// Closing the sheet keeps the vote running; Room vote opens it again with the count.
	await sheet.getByRole('button', { name: 'Close' }).tap();
	await expect(sheet).toHaveCount(0);
	const ballot = phone.getByTestId('ballot-screen');
	await ballot.locator('[aria-pressed]').filter({ hasText: 'Bad Blood' }).tap();
	await ballot.getByRole('button', { name: 'Vote', exact: true }).tap();
	await roomVote.tap();
	await expect(sheet.getByTestId('script-vote-count')).toHaveText('Voted: 1 of 1');

	await sheet.getByRole('button', { name: 'End vote' }).tap();
	const results = sheet.getByTestId('script-vote-results').getByRole('listitem');
	// Play chooses the winner in the board's own New game, the seats carried over.
	await results.filter({ hasText: 'Bad Blood' }).getByRole('button', { name: 'Play' }).tap();
	await expect(sheet).toHaveCount(0);
	await expect(ballot).toHaveCount(0);
	await expect(newGame.getByTestId('script-choice')).toHaveText('Bad Blood');
	await expect(page).toHaveURL(new RegExp(`${board}$`));
	await newGame.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(phone.getByRole('heading', { name: 'Bad Blood', level: 1 })).toBeVisible();
	await phoneContext.close();
});

test(
	"a new game in the same room starts the phone's notes and guesses afresh",
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		// Trevor (2026-10-25): "I loaded into a new game, but I had the same
		// scratch notes from a previous game". A phone keeps its notes, pads, guesses and seat
		// notes per game in a room, not per script.
		const board = await startGame(page);
		await page.goto(`${board}/room`);
		await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
		const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
		const phoneContext = await browser.newContext({ ...testInfo.project.use });
		const phone = await phoneContext.newPage();
		await phone.goto(`/join/${code}`);
		await expect(phone.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();

		await openNotes(phone);
		// The player's own, as no player is chosen: one "+ New note" for the whole list.
		await addNote(phone, phone, { title: 'Game one' });
		await expect(noteRows(phone)).toContainText('Game');
		await expectNotes(phone, ['Game one']);
		await openTab(phone, 'Grim');
		await phone.getByTestId('grim-seat').nth(1).tap();
		await phone
			.getByRole('dialog', { name: 'Seat 2 · Seat 2' })
			.getByRole('button', { name: 'Piano Player', exact: true })
			.tap();
		await phone.keyboard.press('Escape');
		await expect(phone.getByTestId('grim-seat').nth(1)).toHaveAttribute('data-guess', 'true');

		// The same script again, in the same room.
		await page.goto(board);
		await paneButton(page, 'Session', 'End game');
		await page
			.getByRole('alertdialog', { name: 'End game?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
		const second = await startGame(page);
		expect(second).not.toBe(board);
		await expect(phone.getByTestId('grim-seat').nth(1)).not.toHaveAttribute('data-guess', 'true');
		await openNotes(phone);
		// The new game's notebook starts with no notes at all, not a blank one (Trevor, 2026-10-29).
		await expect(phone.getByTestId('new-note')).toBeVisible();
		await expect(phone.locator('[data-note]')).toHaveCount(0);
		await phoneContext.close();
	}
);

test('New game opens a room for the vote before any game or script', async ({
	page,
	browser
}, testInfo) => {
	await addGameModes(page);
	// Three votes, each ended with its 15-second final call (Trevor, 2026-10-26).
	test.setTimeout(150_000);
	// Trevor, 2026-10-23: "allow storytellers to create rooms without having selected a
	// script", so the table can gather and vote first.
	await addSpecialRules(page);
	await page.goto('/new-game');
	// Its own screen (Trevor, 2026-10-26: "voting should be its own screen. Not a popup").
	await page.getByRole('link', { name: 'Room vote' }).tap();
	await expect(page).toHaveURL(/\/room-vote$/);
	const sheet = page.getByRole('main');
	await expect(sheet.getByText('Vote on the next game', { exact: true })).toBeVisible();
	const joinCode = sheet.getByTestId('share-code');
	await expect(joinCode).toHaveText(/^\d{3} \d{3}$/);
	const code = (await joinCode.textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone.getByTestId('join-status')).toHaveText(
		'The Storyteller is choosing a script.'
	);

	await addChoice(page);
	await addChoice(page, { script: 'Bad Blood' });
	await sheet.getByRole('button', { name: 'Open vote' }).tap();
	const ballot = phone.getByTestId('ballot-screen');
	await ballot.locator('[aria-pressed]').filter({ hasText: 'Bad Blood' }).tap();
	await ballot.getByRole('button', { name: 'Vote', exact: true }).tap();
	await expect(sheet.getByTestId('script-vote-count')).toHaveText('Voted: 1 of 1');
	// Ended with its final call, then New vote takes it off the phones.
	await sheet.getByRole('button', { name: 'End vote' }).tap();
	await sheet.getByRole('button', { name: 'New vote' }).tap({ timeout: 20_000 });
	await expect(ballot).toHaveCount(0);

	// Back to New game for a Storyteller who decides not to use the vote (Trevor, 2026-10-26);
	// an open vote is cancelled on the way, so it leaves the phones too.
	await sheet.getByRole('button', { name: 'Back', exact: true }).tap();
	await expect(page).toHaveURL(/\/new-game$/);
	await page.getByRole('link', { name: 'Room vote' }).tap();
	await addChoice(page);
	await addChoice(page, { script: 'Bad Blood' });
	await sheet.getByRole('button', { name: 'Open vote' }).tap();
	await expect(ballot).toBeVisible();
	await sheet.getByRole('button', { name: 'Cancel vote' }).tap();
	await expect(page).toHaveURL(/\/new-game$/);
	await expect(ballot).toHaveCount(0);
	await page.getByRole('link', { name: 'Room vote' }).tap();

	// One vote mixes a script with a special rule, a custom script and a game mode (Trevor,
	// 2026-11-03, plan M33: "you may ask if they want tb +1 vs a custom vs sushi buffet").
	const slots = sheet.getByTestId('script-vote-slots').getByRole('listitem');
	await addChoice(page, { rules: ['+1'] });
	await addChoice(page, { script: 'Bad Blood' });
	await expect(slots).toHaveText([/^1\s*First Round · \+1\s*$/, /^2\s*Bad Blood\s*$/]);
	// The same choice can't go on twice.
	await sheet.getByTestId('vote-new-choice').tap();
	const choice3 = page.getByRole('dialog', { name: 'Choice 3' });
	await setChoice(page, choice3, { game: 'Last Orders', rules: ['+1'] });
	await expect(choice3.getByTestId('vote-choice-label')).toHaveText(/First Round · \+1/);
	await expect(choice3.getByRole('button', { name: 'Confirm', exact: true })).toBeDisabled();
	await choice3.getByRole('button', { name: 'Cancel' }).tap();
	// Its pencil reopens a choice to change it: here to a game mode alone.
	await sheet.getByRole('button', { name: 'Change Bad Blood' }).tap();
	const choice2 = page.getByRole('dialog', { name: 'Choice 2' });
	await setChoice(page, choice2, { script: null, mode: 'Sushi Buffet' });
	await expect(choice2.getByTestId('vote-choice-label')).toHaveText(/Sushi Buffet/);
	await choice2.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(slots).toHaveText([/^1\s*First Round · \+1\s*$/, /^2\s*Sushi Buffet \(Beta\)\s*$/]);
	await sheet.getByRole('button', { name: 'Open vote' }).tap();
	const mixedBallot = phone.getByTestId('ballot-screen');
	await expect(mixedBallot.getByRole('heading', { name: 'Vote on the next game' })).toBeVisible();
	await expect(mixedBallot.getByText('Pick the game to play next.')).toBeVisible();
	await expect(mixedBallot.getByTestId('script-ballot').getByRole('listitem')).toHaveCount(2);
	// Only a choice with a script has details.
	await expect(mixedBallot.getByRole('button', { name: /^Details of/ })).toHaveCount(1);
	await expect(
		mixedBallot.getByRole('button', { name: 'Details of First Round · +1' })
	).toBeVisible();
	await mixedBallot.locator('[aria-pressed]').filter({ hasText: 'Sushi Buffet' }).tap();
	await mixedBallot.getByRole('button', { name: 'Vote', exact: true }).tap();
	const results = sheet.getByTestId('script-vote-results').getByRole('listitem');
	await expect(results.filter({ hasText: 'Sushi Buffet' })).toContainText('Votes: 1');
	// Play comes once the vote has ended.
	await expect(results.getByRole('button', { name: 'Play' })).toHaveCount(0);
	await sheet.getByRole('button', { name: 'End vote' }).tap();
	await expect(sheet.getByRole('button', { name: 'New vote' })).toBeVisible({ timeout: 20_000 });
	await results.filter({ hasText: 'Sushi Buffet' }).getByRole('button', { name: 'Play' }).tap();
	await expect(mixedBallot).toHaveCount(0);
	await expect(modesAndRules(page)).toHaveText(/Sushi Buffet/);

	// A vote on the special rules (Trevor, 2026-10-26: "Voting should allow selecting game
	// modes vs scripts, along with special rules"). Rules stack, so the Storyteller keeps the
	// rules the count favours, or any others, and plays them together.
	await pickModes(page);
	await page.getByRole('link', { name: 'Room vote' }).tap();
	await addChoice(page, { script: null, rules: ['+1'] });
	await addChoice(page, { script: null, rules: ['The Warrens'] });
	await expect(sheet.getByTestId('script-vote-slots').getByRole('listitem')).toHaveText([
		/^1\s*\+1\s*$/,
		/^2\s*The Warrens\s*$/
	]);
	await sheet.getByRole('combobox', { name: 'How players vote' }).tap();
	await page.getByRole('option', { name: 'Multiple choice' }).tap();
	await sheet.getByRole('button', { name: 'Open vote' }).tap();
	// Only special rules: a vote on them, as before.
	await expect(sheet.getByText('Vote on special rules', { exact: true })).toBeVisible();
	const ruleBallot = phone.getByTestId('ballot-screen');
	await expect(ruleBallot.getByRole('heading', { name: 'Vote on special rules' })).toBeVisible();
	await expect(ruleBallot.getByText('Pick every special rule you’d play with.')).toBeVisible();
	await expect(ruleBallot.getByRole('button', { name: /^Details of/ })).toHaveCount(0);
	await ruleBallot.locator('[aria-pressed]').filter({ hasText: '+1' }).tap();
	await ruleBallot.getByRole('button', { name: 'Vote', exact: true }).tap();
	const ruleResults = sheet.getByTestId('script-vote-results').getByRole('listitem');
	await expect(ruleResults.filter({ hasText: '+1' })).toContainText('Votes: 1');
	await sheet.getByRole('button', { name: 'End vote' }).tap();
	const playRules = sheet.getByRole('button', { name: 'Play with these rules' });
	await expect(playRules).toBeVisible({ timeout: 20_000 });
	// The winner is kept to start with; the Storyteller adds The Warrens too.
	await expect(sheet.getByRole('checkbox', { name: 'Play with +1' })).toBeChecked();
	const warrens = sheet.getByRole('checkbox', { name: 'Play with The Warrens' });
	await expect(warrens).not.toBeChecked();
	await ruleResults
		.filter({ hasText: 'The Warrens' })
		.locator('[data-scope="switch"][data-part="control"]')
		.tap();
	await expect(warrens).toBeChecked();
	await playRules.tap();
	await expect(page).toHaveURL(/\/new-game$/);
	await expect(ruleBallot).toHaveCount(0);
	// They come with the game, shown on Character selection (Trevor, 2026-10-29).
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page.getByTestId('setup-special-rules')).toHaveText('Special rules 2');

	await phoneContext.close();
});

test('the Storyteller picks what goes in the middle of the QR code', async ({ page }, testInfo) => {
	// Trevor, 2026-10-20 (plan R1): a custom QR centre logo, or none.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const qr = page.getByRole('img', { name: 'QR code to join the room' });
	await expect(qr.getByTestId('qr-name')).toHaveText('First Round');

	// A dialog with the QR code beside its settings, or on top of them on a phone (Trevor,
	// 2026-10-23, 2026-10-24), which shows each change at once.
	const centre = page.getByRole('dialog', { name: 'QR code settings' });
	await page.getByRole('button', { name: 'QR code settings' }).first().tap();
	const preview = centre
		.getByTestId('qr-preview')
		.getByRole('img', { name: 'QR code to join the room' });
	await expect(preview.getByTestId('qr-name')).toBeVisible();
	const previewBox = (await centre.getByTestId('dialog-aside').boundingBox())!;
	const settingsBox = (await centre.getByTestId('dialog-pane').boundingBox())!;
	if (testInfo.project.name === 'tablet') {
		expect(previewBox.x + previewBox.width).toBeLessThanOrEqual(settingsBox.x);
	} else {
		expect(previewBox.y + previewBox.height).toBeLessThanOrEqual(settingsBox.y);
	}
	await centre.getByRole('combobox', { name: 'QR code centre' }).tap();
	await page.getByRole('option', { name: 'None' }).tap();
	await expect(preview.getByTestId('qr-name')).toHaveCount(0);
	await expect(qr.getByTestId('qr-name')).toHaveCount(0);

	// Picking Your picture opens nothing by itself (Trevor, 2026-10-23); Choose picture does.
	let asked = false;
	page.on('filechooser', () => (asked = true));
	await centre.getByRole('combobox', { name: 'QR code centre' }).tap();
	await page.getByRole('option', { name: 'Your picture' }).tap();
	await expect(centre.getByRole('combobox', { name: 'QR code centre' })).toHaveText(/Your picture/);
	expect(asked).toBe(false);
	// The picture's shape waits, shown but off, until there is a picture.
	const corners = centre.getByRole('combobox', { name: 'Picture corners' });
	await expect(corners).toBeDisabled();
	const chooser = page.waitForEvent('filechooser');
	await centre.getByRole('button', { name: 'Choose picture' }).tap();
	await (
		await chooser
	).setFiles({
		name: 'me.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
			'base64'
		)
	});
	const picture = preview.getByTestId('qr-picture');
	await expect(picture.locator('img')).toHaveAttribute('src', /^data:image\/png/);
	await expect(centre.getByRole('button', { name: 'Change picture' })).toBeEnabled();

	// Its shape, and the code's own squares, change the QR beside them at once.
	await expect(picture).toHaveAttribute('data-corners', 'rounded');
	await corners.tap();
	await page.getByRole('option', { name: 'Round', exact: true }).tap();
	await expect(picture).toHaveAttribute('data-corners', 'circle');
	await centre.getByText('Show the whole picture', { exact: true }).tap();
	await expect(picture).toHaveAttribute('data-whole', 'true');
	const pattern = preview.getByTestId('qr-pattern');
	const squares = await pattern.getAttribute('d');
	await centre.getByRole('combobox', { name: 'QR squares' }).tap();
	await page.getByRole('option', { name: 'Dots' }).tap();
	await expect(pattern).not.toHaveAttribute('d', squares!);
	await expect(pattern).toHaveAttribute('d', /a0\.5,0\.5/);

	// An open list closes when the dialog scrolls under it, rather than riding over its edge;
	// the QR code stays on top as the settings scroll (Trevor, 2026-10-23).
	await centre.getByRole('combobox', { name: 'QR corner markers' }).tap();
	await expect(page.getByRole('listbox')).toBeVisible();
	await page.screenshot({ path: test.info().outputPath('qr-settings-open.png') });
	const settings = centre.getByTestId('dialog-pane');
	const scrolls = await settings.evaluate((el) => el.scrollHeight > el.clientHeight);
	if (scrolls) {
		// Tapping the list scrolled it into view, so scroll whichever way is left.
		await settings.evaluate((el) => el.scrollTo(0, el.scrollTop > 0 ? 0 : el.scrollHeight));
		await expect(page.getByRole('listbox')).toHaveCount(0);
		await page.screenshot({ path: test.info().outputPath('qr-settings-scrolled.png') });
		await expect(preview).toBeInViewport({ ratio: 1 });
	}
	await page.keyboard.press('Escape');

	// It stays on this device.
	await page.reload();
	await expect(qr.getByTestId('qr-picture').locator('img')).toHaveAttribute(
		'src',
		/^data:image\/png/
	);
	await expect(qr.getByTestId('qr-picture')).toHaveAttribute('data-corners', 'circle');
});

test(
	'a phone that joins gets the game script before anyone has a seat',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		// A game with no characters assigned yet: the room can open while the game is in setup.
		const board = await startGame(page);
		await page.goto(`${board}/room`);
		// Read the code once the room is open: before that the share code isn't the room's yet.
		await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
		await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
		const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

		const phoneContext = await browser.newContext({ ...testInfo.project.use });
		const phone = await phoneContext.newPage();
		await phone.goto(`/join/${code}`);
		// The link opens the player view on its Room tab, and the room's script becomes its script
		// (Trevor, 2026-10-19: no separate room page, then "Read the script").
		await expect(phone.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();
		// Every seat is open, so it lands on the Grim to pick one (Trevor, 2026-11-16).
		await expectOnGrim(phone);
		await expectInRoom(phone);
		await openTab(phone, 'Script');
		await expect(phone.getByRole('tabpanel', { name: 'Script' })).toBeVisible();
		await expect(phone).toHaveURL(new RegExp(`/join/${code}$`));
		await phoneContext.close();
	}
);

test(
	'a join screen shows nothing from the phone until the room sends its script',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		// Plan J1 (Trevor, 2026-10-22): "when joining game, there should be no other information
		// available". The phone last used Bad Blood; the room plays First Round.
		const phoneContext = await browser.newContext({ ...testInfo.project.use });
		const phone = await phoneContext.newPage();
		await phone.goto(PLAY_BAD_BLOOD);
		await expect(phone.getByRole('heading', { name: 'Bad Blood', level: 1 })).toBeVisible();
		// A code no room has: only the join form, none of the phone's own script.
		await phone.goto('/join/000000');
		await expect(phone.getByRole('heading', { name: 'Join game', level: 1 })).toBeVisible();
		await expect(phone.getByRole('tab')).toHaveCount(0);
		await expect(phone.getByText('Bad Blood')).toHaveCount(0);

		const board = await startGame(page);
		await page.goto(`${board}/room`);
		await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
		await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
		const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
		await phone.goto(`/join/${code}`);
		// Once in the room, its script, and only that.
		await expect(phone.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();
		await openTab(phone, 'Script');
		await expect(phone.getByRole('tabpanel', { name: 'Script' })).not.toContainText('Bad Blood');
		await phoneContext.close();
	}
);

test('Share and Copy link carry the room code as well as the link', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.addInitScript(() => {
		const w = window as unknown as { shared?: ShareData };
		Object.defineProperty(navigator, 'share', {
			configurable: true,
			value: async (data: ShareData) => void (w.shared = data)
		});
	});
	const board = await startGame(page, 'Sam');
	await page.goto(`${board}/room`);
	// Read the code once the room is open: before that the share code isn't the room's yet.
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\D/g, '');
	expect(code).toMatch(/^\d{6}$/);
	const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
	// The room's one link (Trevor, 2026-10-26): Join game, with its code.
	const link = new RegExp(`/join/${code}#pick$`);
	// The script's name sits in the middle of the join QR, as it has no logo (Trevor, 2026-10-19).
	const qr = page.getByRole('img', { name: 'QR code to join the room' });
	await expect(qr.getByTestId('qr-name')).toHaveText('First Round');
	await expect(qr.getByTestId('script-logo')).toHaveCount(0);

	await page.getByRole('button', { name: 'Share', exact: true }).first().tap();
	const shared = await page.evaluate(() => (window as unknown as { shared: ShareData }).shared);
	expect(shared.text).toContain(spaced);
	// The text names the game as its byline does (Trevor, 2026-10-19).
	expect(shared.text).toContain(
		`Join the game on ${APP_NAME}: First Round by Wildheart · Storyteller: Sam.`
	);
	expect(shared.url).toMatch(link);

	await page.getByRole('button', { name: 'Copy link' }).first().tap();
	const copied = await page.evaluate(() => navigator.clipboard.readText());
	expect(copied).toContain(spaced);
	expect(copied.split('\n').at(-1)).toMatch(link);

	// It opens Join game with the code filled in, so whoever opens it picks how to join.
	const opened = await context.newPage();
	await opened.goto(shared.url!);
	await expect(opened).toHaveURL(new RegExp(`/join-game#${code}$`));
	await expect(opened.getByTestId('room-preview')).toContainText('First Round');
	await expect(opened.getByRole('button', { name: 'Join as player' })).toBeEnabled();
	await expect(opened.getByTestId('join-status')).toHaveCount(0);
	await opened.close();
});

// Trevor, 2026-12-24: "Scanning a join code didn't route my app to the proper page".
test('a scanned code shows its game at the top of Join game', async ({ page }) => {
	const box = page.getByRole('textbox', { name: 'Room Code' });
	// The room's QR, opened by the device's camera app.
	await page.goto('/join/000001#pick');
	await expect(box).toHaveValue(/^000\s?001$/);
	await expect(box).toBeInViewport();
	await expect(page.getByTestId('room-preview')).toHaveText('There’s no open game with this code.');

	// A link to another room, pressed while Join game is open.
	await page.evaluate(() => {
		const link = document.createElement('a');
		link.href = '/join-game#000002';
		document.body.append(link);
		link.click();
		link.remove();
	});
	await expect(box).toHaveValue(/^000\s?002$/);

	// One frame of an animated code that names a live room opens the scanner for the rest.
	await page.goto('/');
	await page.goto('/join-game#r=000001&q=GB2:a:900:1:AAAA');
	await expect(page.getByRole('dialog', { name: 'Scan a code' })).toBeVisible();
});

// Plan M273 (Trevor, 2027-01-02, picked "A: Code, your games, one list").
test('Join game is one page: the code, your games, then every game to join', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem(
			'grim-games:room-recent',
			JSON.stringify([{ code: '222111', script: 'Bad Blood', at: Date.now() }])
		)
	);
	await page.route('**/api/room/222111', (route) =>
		route.fulfill({
			json: {
				open: true,
				script: { name: 'Bad Blood' },
				storyteller: 'Jonas',
				seats: 9,
				seated: 6
			}
		})
	);
	await page.goto('/join-game');
	await expect(page.getByRole('tab')).toHaveCount(0);
	const box = page.getByRole('textbox', { name: 'Room Code' });
	const mine = page.getByTestId('your-games');
	const find = page.getByTestId('find-games');
	await expect(mine).toContainText('Storyteller: Jonas');
	for (const part of ['Open now', 'Coming up'])
		await expect(find.getByRole('heading', { name: part })).toBeVisible();
	const top = async (at: Locator) => (await at.boundingBox())!.y;
	const before = await top(mine);
	expect(await top(box)).toBeLessThan(before);
	expect(before).toBeLessThan(await top(find));

	// The code's game shows in place: nothing under it moves.
	await box.fill('222111');
	await expect(page.getByTestId('room-preview')).toContainText(/Storyteller: Jonas.*6 of 9 seated/);
	await expect(page.getByRole('button', { name: 'Join as player' })).toBeEnabled();
	expect(await top(mine)).toBeCloseTo(before, 0);

	// See all has each game's way out.
	const all = await allYourGames(page);
	await all.getByRole('button', { name: 'Leave Bad Blood' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(all.getByText('No games', { exact: true })).toBeVisible();
});

test('a phone can type a code, and wrong codes say so', async ({ page }) => {
	await page.goto('/join/12345');
	await expect(page.getByRole('alert')).toHaveText('Room codes have six digits.');
	await page.goto('/join-game');
	const join = page.getByRole('button', { name: 'Join as player' });
	await expect(join).toBeDisabled();
	await page.getByRole('textbox', { name: 'Room Code' }).fill('000 001');
	// No room has this code, so the page says so before anyone joins (Trevor, 2026-10-19).
	await expect(page.getByTestId('room-preview')).toHaveText('There’s no open game with this code.');
	await expect(join).toBeDisabled();
});

test('a typed code shows the game it opens before the phone joins', async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-19): "you type in the code, and then it shows you what game you will be joining".
	const board = await startGame(page, 'Sam');
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto('/join-game');
	const preview = phone.getByTestId('room-preview');
	const join = phone.getByRole('button', { name: 'Join as player' });
	const before = (await preview.boundingBox())!;
	const field = phone.getByRole('textbox', { name: 'Room Code' });
	await field.tap();
	await field.pressSequentially(code);
	await expect(preview.getByText('First Round', { exact: true })).toBeVisible();
	await expect(preview).toContainText('0 of 8 seated');
	await expect(preview.getByTestId('game-storyteller')).toHaveText('Storyteller: Sam');
	// The game fills space kept for it: nothing moves.
	expect((await preview.boundingBox())!.height).toBeCloseTo(before.height, 0);
	await join.tap();
	await expect(phone).toHaveURL(new RegExp(`/join/${code}$`));
	await expectInRoom(phone);
	// The game screen names the Storyteller in Game info, from the grim's corner (Trevor,
	// 2026-10-19: the player's script names the Storyteller too).
	const storytellerNamed = async () => {
		await openTab(phone, 'Grim');
		await phone.getByTestId('grim-game-info').tap();
		const info = phone.getByRole('dialog', { name: GAME_INFO });
		await expect(info.getByTestId('game-info')).toContainText('Sam');
		await phone.keyboard.press('Escape');
		await expect(info).toBeHidden();
	};
	await storytellerNamed();
	await phone.goto('/play');
	await storytellerNamed();
	await phoneContext.close();
});

test('Join game in the menu takes a typed code, with spaces, and says when no game has it', async ({
	page
}) => {
	await page.goto('/');
	await menuButton(page).tap();
	await page.getByRole('link', { name: 'Join game' }).tap();
	await expect(page).toHaveURL(/\/join-game$/);
	await expect(page.getByRole('heading', { name: 'Join game', level: 1 })).toBeVisible();
	// Nothing to print or share before a game is joined, so neither shows (Trevor, 2026-10-23).
	for (const name of ['Print script', 'Share script'])
		await expect(page.getByRole('button', { name })).toHaveCount(0);
	const field = page.getByRole('textbox', { name: 'Room Code' });
	await field.fill(' 482-913 ');
	// No room has this code, so the screen says so in place and Enter doesn't leave it.
	await expect(page.getByTestId('room-preview')).toHaveText('There’s no open game with this code.');
	await field.press('Enter');
	await expect(page).toHaveURL(/\/join-game$/);
	await expect(field).toHaveValue('482913');
});

test('the room code goes in one box per digit, and takes no more than the code holds', async ({
	page
}) => {
	// Trevor (2026-10-18): limit entry to the code's real length, with a box for each digit.
	await page.goto('/join-game');
	const field = page.getByRole('textbox', { name: 'Room Code' });
	const boxes = page.locator('.code-field .box');
	const join = page.getByRole('button', { name: 'Join as player' });
	await expect(boxes).toHaveCount(6);
	await field.tap();
	await field.pressSequentially('48291');
	await expect(boxes).toHaveText(['4', '8', '2', '9', '1', '']);
	await expect(join).toBeDisabled();
	// Letters are dropped, and a seventh digit doesn't fit.
	await field.pressSequentially('x37');
	await expect(boxes).toHaveText(['4', '8', '2', '9', '1', '3']);
	await expect(field).toHaveValue('482913');
	// A full code is looked up; no room has this one.
	await expect(page.getByTestId('room-preview')).toHaveText('There’s no open game with this code.');
	await expect(join).toBeDisabled();
	// Backspace steps back one box.
	await field.press('Backspace');
	await expect(boxes).toHaveText(['4', '8', '2', '9', '1', '']);
	// A pasted code fills every box, spaces and all.
	await page.locator('form').getByRole('button', { name: 'Clear' }).tap();
	await expect(boxes).toHaveText(['', '', '', '', '', '']);
	await field.focus();
	await field.fill('482 913');
	await expect(boxes).toHaveText(['4', '8', '2', '9', '1', '3']);
	// The boxes fit beside each other on a phone, and the X sits after the last one.
	const last = (await boxes.last().boundingBox())!;
	const clear = (await page.locator('form').getByRole('button', { name: 'Clear' }).boundingBox())!;
	expect(clear.x).toBeGreaterThanOrEqual(last.x + last.width - 1);
	expect(
		new Set(await boxes.evaluateAll((b) => b.map((x) => Math.round(x.getBoundingClientRect().top))))
			.size
	).toBe(1);
});

test('the Worker refuses bad room requests', async ({ request }) => {
	expect((await request.get('/api/room/ABCDEF')).status()).toBe(400);
	expect((await request.post('/api/rooms', { data: { hostKeyHash: 'nope' } })).status()).toBe(400);
	expect((await request.get('/api/rooms')).status()).toBe(405);
});

test('a room tells an app too old for it to update', async ({ page, browser }, testInfo) => {
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	// Read the code once the room is open: before that the share code isn't the room's yet.
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\D/g, '');

	// The real Worker turns away a hello in a protocol older than it accepts.
	const reply = await page.evaluate(
		(url) =>
			new Promise<string>((done) => {
				const ws = new WebSocket(url);
				ws.onopen = () =>
					ws.send(
						JSON.stringify({ type: 'hello', role: 'player', key: 'a'.repeat(64), protocol: 0 })
					);
				ws.onmessage = (event) => done(String(event.data));
				// A room that hangs up without a word fails here with its reason, not on a timeout.
				ws.onclose = (event) => done(JSON.stringify(`closed: ${event.code} ${event.reason}`));
			}),
		`${new URL(page.url()).origin.replace(/^http/, 'ws')}/api/room/${code}`
	);
	expect(JSON.parse(reply)).toEqual({ type: 'refused', reason: 'too-old' });

	// A phone told so says what to do instead of "closed or wrong".
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.routeWebSocket(/\/api\/room\//, (ws) => {
		ws.onMessage(() => ws.send(JSON.stringify({ type: 'refused', reason: 'too-old' })));
	});
	await phone.goto(`/join/${code}`);
	await expect(phone.getByRole('alert')).toHaveText(
		`This room needs a newer version of ${APP_NAME}. Refresh to update.`
	);
	await phoneContext.close();
});

test.describe(() => {
	// This one needs the app's service worker, which the config blocks for every other test.
	test.use({ serviceWorkers: 'allow' });
	test('a phone built before the Storyteller app looks for the update, and plays on', async ({
		page
	}) => {
		// Trevor, 2026-10-26: an older app is nudged to update, never blocked.
		await page.addInitScript(() => {
			const looks = { count: 0 };
			Object.assign(window, { looks });
			const update = ServiceWorkerRegistration.prototype.update;
			ServiceWorkerRegistration.prototype.update = function () {
				looks.count++;
				return update.call(this);
			};
		});
		// The service worker from an earlier visit is in place, as it is on a phone that has the app.
		await page.goto('/');
		await page.evaluate(() => navigator.serviceWorker.ready);
		await page.routeWebSocket(/\/api\/room\//, (ws) => {
			ws.onMessage(() =>
				ws.send(
					JSON.stringify({
						type: 'player-view',
						me: { memberId: 'me' },
						takenSeats: [],
						storytellerBuiltAt: '2999-01-01T00:00:00.000Z'
					})
				)
			);
		});
		await page.goto('/join/123456');
		await expect
			.poll(() =>
				page.evaluate(() => (window as unknown as { looks: { count: number } }).looks.count)
			)
			.toBeGreaterThan(0);
		// Nothing is blocked: the join form is still there to use.
		await expect(page.getByRole('alert')).toHaveCount(0);
	});
});

test('a spectator watches the whole grimoire with Grim view, after promising', async ({
	page,
	browser
}, testInfo) => {
	// Specters (Trevor, 2026-10-18): spectators see the Storyteller's grimoire live, after
	// promising not to spoil the game. The Storyteller gives it to one person at a time on
	// Players, in place of a password (2026-11-16, option A).
	// It walks every Grim view control on top (2026-11-15): 24s on a laptop, more on CI.
	test.setTimeout(90_000);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const viewerContext = await browser.newContext({ ...testInfo.project.use });
	const viewer = await viewerContext.newPage();
	await viewer.goto(`/join/${code}`);
	await openProfile(viewer);
	await setPlayerName(viewer, 'Pat');
	await viewer.keyboard.press('Escape');
	await page.goto(board);
	await giveGrimView(page, viewer, 'Pat');
	const pledge = viewer.getByRole('alertdialog', { name: 'Before you watch' });
	await expect(viewer.getByRole('button', { name: /^Seat 1:/ })).toBeVisible();
	// The fair-play line stays bottom right while watching, short; tapping it shows the whole
	// warning (Trevor, 2026-10-28). The pledge's own notice may still be closing, so by name.
	const fairPlay = viewer.getByRole('button', { name: 'This is for your eyes only.' });
	await expect(fairPlay).toBeVisible();
	await fairPlay.tap();
	await expect(viewer.getByTestId('fair-play-full')).toContainText('Please do not screenshot');
	await expect(viewer.getByRole('dialog', { name: 'Do Not Share With Players' })).toBeVisible();
	await viewer.keyboard.press('Escape');
	await expect(viewer.getByTestId('fair-play-full')).toBeHidden();
	// What only reads opens (Trevor, 2026-11-15): the grim cover, the pane, Script and Share.
	// No View-Only label and no Info tokens, which only the Storyteller shows; the Day and ⋯ are
	// the pane's, as the Storyteller's are (Trevor, 2026-11-18).
	const toolbar = viewer.getByRole('toolbar', { name: 'Binder' });
	await expect(toolbar.getByTestId('view-only')).toHaveCount(0);
	await expect(toolbar.getByRole('button', { name: 'Info tokens', exact: true })).toHaveCount(0);
	await expect(toolbar.getByTestId('cover-button')).toBeVisible();
	for (const name of ['Script', 'Share'])
		await expect(toolbar.getByRole('button', { name, exact: true })).toBeEnabled();
	for (const name of ['Day', 'More'])
		await expect(toolbar.getByRole('button', { name, exact: true })).toHaveCount(0);
	// Script is the players' own view, as the Storyteller's Script opens it.
	await toolbar.getByRole('button', { name: 'Script', exact: true }).tap();
	const players = viewer.getByRole('dialog', { name: 'First Round' });
	await expect.poll(() => frameNames(players)).toEqual(['Grim', 'Game', 'Players', 'More']);
	await viewer.keyboard.press('Escape');
	await expect(players).toHaveCount(0);
	// Share hands on the game's link and join code.
	await toolbar.getByRole('button', { name: 'Share', exact: true }).tap();
	await expect(viewer.getByRole('dialog').getByTestId('share-code')).toBeVisible();
	await viewer.keyboard.press('Escape');
	// The pane reads the Beast's bluffs (Trevor, 2026-11-15: "see lunatic bluffs"), with nothing
	// to change, and leaves out the Storyteller's own parts: no Players, Night, Seats or Sounds.
	const pane = await openPane(viewer, 'Bluffs');
	// On a phone the subjects are the bar's, after Grim.
	const phone = await paneIsSheet(viewer);
	await expect(
		viewer.getByRole('tablist', { name: 'Game', exact: true }).getByRole('tab')
	).toHaveText(
		phone
			? ['Grim', 'Game', 'More']
			: ['Day', 'Votes', 'Bluffs', 'Script', 'History', 'Theme', 'Session']
	);
	if (phone)
		await expect(
			pane.getByRole('tablist', { name: 'Game views', exact: true }).getByRole('tab')
		).toHaveText(['Day', 'Votes', 'Bluffs', 'Script', 'History']);
	const bluffs = pane.getByTestId('pane-bluffs');
	await expect(bluffs.getByTestId('bluff-set').first()).toBeVisible();
	await expect(bluffs.getByRole('button', { name: /^Choose|^Show|^Clear|^Add a set/ })).toHaveCount(
		0
	);
	await openPane(viewer, 'History');
	await expect(pane.getByTestId('history')).toBeVisible();
	await openPane(viewer, 'Session');
	if (phone)
		await expect(
			pane.getByRole('tablist', { name: 'More views', exact: true }).getByRole('tab')
		).toHaveText(['Theme', 'Session']);
	await expect(pane.getByRole('button', { name: 'End game' })).toHaveCount(0);
	await closePane(viewer);
	const timer = viewer.getByTestId('day-timer');
	await expect(timer).toBeVisible();
	for (const button of await timer.getByRole('button').all()) await expect(button).toBeDisabled();
	await viewer.getByRole('button', { name: /^Seat 1:/ }).tap();
	// Only Grim view's own screen is open.
	await expect(
		viewer.locator(
			'[data-part="content"][data-state="open"]:is([data-scope="dialog"], [data-scope="drawer"])'
		)
	).toHaveCount(1);
	await expect(viewer.getByText('Only the Storyteller can change this game.')).toHaveCount(0);
	// Game info, from the corner where it shows, has no pencil for a viewer.
	const corner = viewer.getByTestId('grim-view-board').getByTestId('mode-menu');
	if (await corner.isVisible()) {
		await corner.tap();
		await expect(viewer.getByRole('dialog', { name: GAME_INFO })).toBeVisible();
		await expect(viewer.getByTestId('game-info-edit')).toHaveCount(0);
		await viewer.keyboard.press('Escape');
		await expect(viewer.getByRole('dialog', { name: GAME_INFO })).toBeHidden();
		await expect(viewer.getByTestId('grim-view-board')).toBeVisible();
	}

	// The Storyteller's changes show live.
	await page.goto(board);
	// The board shows an eye and how many watch, above the script name (Trevor, 2026-10-22),
	// wherever the corner has room for the name; never on the viewer's own board.
	const title = page.getByTestId('script-title');
	if (await title.isVisible())
		await expect(title.getByTestId('board-watchers')).toHaveAccessibleName('1 watching');
	await expect(viewer.getByTestId('grim-view-board').getByTestId('board-watchers')).toHaveCount(0);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill('Alex');
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await expect(viewer.getByRole('button', { name: /^Seat 1: Alex/ })).toBeVisible();

	// The viewer's timer follows the Storyteller's (Trevor, 2026-10-19).
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	const watched = viewer.getByTestId('day-timer');
	await expect(watched).not.toHaveAttribute('data-running');
	// The Storyteller's Start and Pause: in the top bar, or a phone's timer sheet.
	const controls = await timerControls(page);
	await controls.getByRole('button', { name: 'Start timer' }).tap();
	await expect(watched).toHaveAttribute('data-running', '');
	const clock = watched.getByRole('timer');
	const first = await clock.textContent();
	await expect(clock).not.toHaveText(first ?? '');
	await controls.getByRole('button', { name: 'Pause timer' }).tap();
	await expect(watched).not.toHaveAttribute('data-running');
	await expect(clock).toHaveText((await controls.getByRole('timer').textContent()) ?? '');
	await closeTimerSheet(page);

	// A reminder the Storyteller puts down can be tapped to read it (Trevor, 2026-11-15), in
	// the Storyteller's own reminder dialog with nothing to change.
	// No characters are dealt, so the ∞ token it is.
	const bin = await openBin(page);
	await dragToSeat(page, bin.getByRole('button', { name: 'Generic reminder', exact: true }), 2);
	if ((await page.getByRole('dialog').count()) > 0) await page.keyboard.press('Escape');
	await closeBin(page);
	// On the board, not the bank's disabled copy.
	await viewer
		.getByTestId('grim-view-board')
		.locator('button[aria-label^="Generic reminder"]:enabled')
		.tap();
	const about = viewer.getByRole('dialog', { name: /^Generic reminder/ });
	await expect(about).toBeVisible();
	await expect(about.getByRole('button', { name: 'Remove reminder' })).toHaveCount(0);
	await viewer.keyboard.press('Escape');
	await expect(about).toBeHidden();

	// The board's background is the Storyteller's, not the viewer's own (Trevor, 2026-10-26).
	await expect(viewer.getByTestId('board-background')).toHaveAttribute('data-layers', '4');
	const settings = await openBoardTheme(page, 'Background');
	// It comes through the room; one made of layers does in public-town.e2e.ts.
	await settings.getByLabel('Background image file').setInputFiles({
		name: 'table.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNoUFAAIgYIBQAWjgMBwmTFJwAAAABJRU5ErkJggg==',
			'base64'
		)
	});
	await closePane(page);
	await expect(viewer.getByTestId('board-background')).toHaveAttribute(
		'style',
		/\/api\/room\/\d{6}\/image\/[0-9a-f]{64}/
	);

	// A seat opens its character to read, never the seat sheet.
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: /^Character for / })
		.getByRole('button', { name: 'Barkeep', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(viewer.getByRole('button', { name: /^Seat 1: Alex.*Barkeep/ })).toBeVisible();
	await viewer.getByRole('button', { name: /^Seat 1:/ }).tap();
	await expect(viewer.getByRole('dialog', { name: 'Barkeep' })).toBeVisible();
	await expect(
		viewer.locator('[data-scope="drawer"][data-part="content"][data-state="open"]')
	).toHaveCount(0);
	await viewer.keyboard.press('Escape');

	// Every open asks again.
	await viewer.reload();
	await expect(pledge).toBeVisible();
	await pledge.getByRole('button', { name: 'Confirm' }).tap();
	await expect(viewer.getByRole('button', { name: /^Seat 1: Alex/ })).toBeVisible();

	// Turning it off takes the grimoire away at once.
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('connection-dot')).toBeVisible();
	await page.goto(board);
	await playerAction(page, 'Pat', 'Stop Grim view');
	await expect(viewer.getByTestId('grim-view-board')).toHaveCount(0);
	await expect(viewer.getByTestId('grim-tools').getByText('Grim view')).toHaveCount(0);
	await closePane(page);
	await viewerContext.close();
});

test("the players' Grim shows what the town knows, and each player's own guesses", async ({
	page,
	browser
}, testInfo) => {
	// Some 180 steps on two screens: 24 s alone, and over 30 s on a slow CI runner.
	test.setTimeout(60_000);
	// Trevor (2026-10-19): "only publicly known information, such as who is alive, who is
	// dead, who has dead votes", and "players can tap a player and put what they think they are".
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();
	await openTab(phone, 'Grim');
	const seats = phone.getByTestId('grim-seat');
	await expect(seats).toHaveCount(8);
	await expect(seats.first()).toHaveAttribute('aria-label', 'Seat 1: Seat 1');
	// Drawn as the board is (plan J13), with the board's line of game info: the
	// join code, the night or day, and Game time.
	const corner = phone.getByTestId('player-grim').getByTestId('script-title');
	await expect(corner).toContainText('First Round');
	await expect(corner.getByTestId('board-room-code')).toContainText(code.slice(3));
	// Game time ticks, so it is read as the board shows it, not to the second.
	await expect(page.getByTestId('board-game-clock')).toContainText('Game time');
	await expect(corner.getByTestId('board-game-clock')).toContainText('Game time');
	// No count of its own over the town (Trevor, 2026-10-27: "remove character count"), and
	// every control on the town sits in its top right, in one row with Full screen (Trevor,
	// 2026-10-27: "All controls on a player grim should be in the top right, next to the full
	// screen button"), Full screen last.
	await expect(phone.getByTestId('grim-counts')).toHaveCount(0);
	const town = (await phone.getByTestId('player-grim').boundingBox())!;
	const full = (await phone
		.getByRole('button', { name: 'Full screen', exact: true })
		.boundingBox())!;
	const shape = (await phone.getByTestId('match-shape').boundingBox())!;
	expect(shape.y).toBeGreaterThanOrEqual(town.y);
	expect(shape.y + shape.height).toBeLessThan(town.y + town.height * 0.2);
	expect(Math.abs(shape.y + shape.height / 2 - (full.y + full.height / 2))).toBeLessThan(2);
	expect(shape.x + shape.width).toBeLessThan(full.x);
	// Hide guesses is the game screen's toolbar's (Trevor, 2026-12-18), not the town's.
	await expect(phone.getByTestId('player-grim').getByTestId('hide-guesses')).toHaveCount(0);
	await expect(
		phone.getByRole('toolbar', { name: 'Your grim' }).getByTestId('hide-guesses')
	).toBeVisible();
	// Game info has every line, whether the corner shows it or not (2026-12-24: Players said
	// "None" while the Storyteller's board left them out).
	await expect(corner.getByTestId('board-players')).toHaveCount(0);
	await phone.getByTestId('grim-game-info').tap();
	const info = phone.getByRole('dialog', { name: GAME_INFO });
	await expect(info.locator('[data-field="players"]')).toContainText('Players 8');
	await expect(info.locator('[data-type="townsfolk"]')).toHaveText('5 Citizens');
	await expect(info.locator('[data-field="mode"]')).toHaveText('Standard');
	await expect(info.locator('[data-field="join-code"]')).toHaveText(
		`${code.slice(0, 3)} ${code.slice(3)}`
	);
	await phone.keyboard.press('Escape');
	await expect(info).toBeHidden();
	// Each corner line follows the Storyteller's choices in Theme > Board (Trevor, 2026-10-24).
	const lines = await openBoardTheme(page, 'Board');
	await lines.getByText('Author', { exact: true }).tap();
	await lines.getByText('Players', { exact: true }).tap();
	await closePane(page);
	await expect(corner).not.toContainText('by Wildheart');
	await expect(corner.getByTestId('board-players')).toContainText('Players: 8');
	// In a game the Script tab's Players section shows only the table's numbers, each in a
	// box, and no other count can be picked: the seats set it (Trevor, 2026-10-27).
	await openTab(phone, 'Script');
	await expect(phone.getByTestId('setup-table')).toHaveCount(0);
	const counts = phone.getByTestId('game-counts');
	for (const [type, n] of Object.entries({
		players: '8',
		townsfolk: '5',
		outsider: '1',
		minion: '1',
		demon: '1',
		traveller: '0'
	}))
		await expect(counts.getByTestId(`count-${type}`)).toHaveText(n);
	// An Omen the Storyteller adds reaches the phones with its setup change (Trevor,
	// 2026-10-27).
	await paneButton(page, 'Session', 'Add rule');
	await page
		.getByRole('dialog', { name: 'Add rule' })
		.getByRole('button', { name: 'Loose Headcount', exact: true })
		.tap();
	await expect(counts.getByTestId('count-outsider')).toHaveText('0–2');
	await openTab(phone, 'Grim');

	// The Storyteller executes seat 1, and the ghost vote is spent in front of everyone.
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	await expect(seats.first()).toHaveAttribute(
		'aria-label',
		'Seat 1: Seat 1, dead, ghost vote not used'
	);
	await sheet.getByRole('button', { name: 'Ghost vote' }).tap();
	await expect(seats.first()).toHaveAttribute(
		'aria-label',
		'Seat 1: Seat 1, dead, ghost vote used'
	);
	await expect(seats.first().getByTestId('dead-mark')).toHaveAttribute('data-vote', 'used');

	// A guess is the player's own, on this phone only, and stays after a reload. The sheet
	// stays open, its guesses at the top, so a seat can take more than one.
	await seats.nth(1).tap();
	const seatTwo = phone.getByRole('dialog', { name: 'Seat 2 · Seat 2' });
	const yours = seatTwo.getByTestId('seat-guesses');
	await expect(yours).toHaveText(/No guesses/);
	await seatTwo.getByRole('button', { name: 'Piano Player', exact: true }).tap();
	await expect(seats.nth(1)).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, your guess: Piano Player'
	);
	await expect(seats.nth(1)).toHaveAttribute('data-guess', 'true');
	await expect(seats.nth(1).getByTestId('split-guesses')).toHaveCount(0);
	// Several roles for one seat (Trevor, 2026-10-25), all on the token at once, split in
	// halves, the newest on the left (Trevor, 2026-11-13).
	await seatTwo.getByRole('button', { name: 'Peeping Tom', exact: true }).tap();
	await expect(yours.getByRole('button')).toHaveCount(2);
	await expect(yours.getByRole('button').first()).toContainText('Peeping Tom');
	await phone.keyboard.press('Escape');
	await expect(seatTwo).toBeHidden();
	await expect(seats.nth(1)).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, your guess: Peeping Tom, Piano Player'
	);
	const slices = seats.nth(1).getByTestId('guess-slice');
	await expect(slices).toHaveCount(2);
	await expect(slices.first().getByRole('img', { name: 'Peeping Tom' })).toBeVisible();
	await expect(slices.last().getByRole('img', { name: 'Piano Player' })).toBeVisible();
	// Each icon sits in the middle of its own half, inside the token, the newest on the left.
	const token = (await seats.nth(1).getByTestId('split-guesses').boundingBox())!;
	const spy = (await slices.first().getByRole('img', { name: 'Peeping Tom' }).boundingBox())!;
	const empathIcon = (await slices
		.last()
		.getByRole('img', { name: 'Piano Player' })
		.boundingBox())!;
	const middle = token.x + token.width / 2;
	expect(spy.x).toBeGreaterThanOrEqual(token.x);
	expect(spy.x + spy.width / 2).toBeLessThan(middle);
	expect(empathIcon.x + empathIcon.width / 2).toBeGreaterThan(middle);
	expect(empathIcon.x + empathIcon.width).toBeLessThanOrEqual(token.x + token.width);
	// In the sheet, tapping a guess in the Guesses row takes it off (Trevor, 2026-11-10), as
	// tapping it in the list does.
	await seats.nth(1).tap();
	await yours.getByRole('button', { name: /Peeping Tom/ }).tap();
	await expect(yours.getByRole('button')).toHaveCount(1);
	await expect(yours.getByRole('button').first()).toContainText('Piano Player');
	await phone.keyboard.press('Escape');
	await expect(seats.nth(1)).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, your guess: Piano Player'
	);
	// Or only a type, or only good or evil (Trevor, 2026-10-24).
	await seats.nth(2).tap();
	const guessSheet = phone.getByRole('dialog', { name: 'Seat 3 · Seat 3' });
	await guessSheet.locator('[data-guess-key="type:townsfolk"]').tap();
	await phone.keyboard.press('Escape');
	await expect(seats.nth(2)).toHaveAttribute('aria-label', 'Seat 3: Seat 3, your guess: Citizen');
	const generic = seats.nth(2).getByRole('img', { name: 'Citizen' });
	await expect(generic).toBeVisible();
	// The longest type's word fits the token whole, not cut to "Towns…" (2026-10-28), and the
	// guess's dashed ring is the seat's round one only, not square edges round the token's own
	// drawing (Trevor, 2026-10-28: "dash line error").
	const fit = await seats.nth(2).evaluate((seat) => {
		const word = seat.querySelector('.word')!;
		const token = seat.querySelector('.generic')!.getBoundingClientRect();
		const box = word.getBoundingClientRect();
		return {
			inside: box.left >= token.left && box.right <= token.right,
			clipped: word.scrollWidth > word.clientWidth,
			drawn: getComputedStyle(seat.querySelector('svg .face')!).outlineStyle
		};
	});
	expect(fit).toEqual({ inside: true, clipped: false, drawn: 'none' });
	await seats.nth(3).tap();
	await phone
		.getByRole('dialog', { name: 'Seat 4 · Seat 4' })
		.getByRole('button', { name: 'Good', exact: true })
		.tap();
	await phone.keyboard.press('Escape');
	await expect(seats.nth(3)).toHaveAttribute('aria-label', 'Seat 4: Seat 4, your guess: Good');
	await phone.reload();
	await openTab(phone, 'Grim');
	await expect(seats.nth(1)).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, your guess: Piano Player'
	);
	await expect(seats.nth(2)).toHaveAttribute('aria-label', 'Seat 3: Seat 3, your guess: Citizen');
	await phoneContext.close();
});

test("a Stranger's seat on the players' Grim takes only Good or Evil", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-26): "Travelers cannot set guess for other characters, only alignment."
	// The town is told a Stranger's character,
	// so a player marks only whether they think the Stranger is good or evil.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();
	await page.getByRole('button', { name: /^Seat 2:/ }).tap();
	const st = page.locator('[data-scope="drawer"][data-part="content"]');
	await st.getByRole('button', { name: 'Choose character' }).first().tap();
	const pick = page.getByRole('dialog', { name: 'Character for Seat 2' });
	await pick.getByRole('searchbox').fill('Fall Guy');
	await pick.getByRole('button', { name: /^Fall Guy/ }).tap();
	// The Storyteller's own pick of its alignment stays theirs.
	await page
		.getByRole('dialog', { name: 'Alignment' })
		.getByRole('button', { name: 'Decide later' })
		.tap();
	await page.keyboard.press('Escape');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	const seat = phone.getByTestId('grim-seat').nth(1);
	await expect(seat).toHaveAttribute('aria-label', 'Seat 2: Seat 2, Stranger: Fall Guy');
	await seat.tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 2 · Seat 2' });
	// Good and Evil, and nothing else to guess.
	await expect(sheet.locator('[data-guess-key]')).toHaveCount(2);
	await expect(sheet.getByRole('button', { name: 'Henchman', exact: true })).toHaveCount(0);
	await expect(sheet.getByRole('searchbox')).toHaveCount(0);
	await sheet.getByRole('button', { name: 'Evil', exact: true }).tap();
	await expect(seat).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, Stranger: Fall Guy, your guess: Evil'
	);
	// The other alignment replaces it, and the same one again takes it off.
	await sheet.getByRole('button', { name: 'Good', exact: true }).last().tap();
	await expect(seat).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, Stranger: Fall Guy, your guess: Good'
	);
	await sheet.getByRole('button', { name: 'Good', exact: true }).last().tap();
	await expect(seat).toHaveAttribute('aria-label', 'Seat 2: Seat 2, Stranger: Fall Guy');
	await phone.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await phoneContext.close();
});

test("in the installed app a player's Grim fills the window without the browser's full screen", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-11-10): Chrome's "drag from the top to exit full screen" notice is all the
	// browser's full screen adds in the installed app, which has no address bar to hide.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.addInitScript(() => {
		const real = window.matchMedia.bind(window);
		window.matchMedia = (query: string) =>
			query.includes('display-mode: standalone')
				? ({ ...real(query), matches: true, media: query } as MediaQueryList)
				: real(query);
	});
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	const fullScreen = phone.getByRole('button', { name: 'Full screen', exact: true });
	await fullScreen.tap();
	await expect(fullScreen).toHaveAttribute('aria-pressed', 'true');
	const town = (await phone.getByTestId('player-grim').boundingBox())!;
	expect(Math.round(town.height)).toBe(phone.viewportSize()!.height);
	expect(await phone.evaluate(() => document.fullscreenElement)).toBeNull();
	await phoneContext.close();
});

test("a player's Grim fills the screen from its own corner, and a seat's sheet opens over it", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-27): "Allow players to also set their grim view to full screen, same thing
	// as town square ... with full screen in top right of town grim view".
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	const town = phone.getByTestId('player-grim');
	const fullScreen = phone.getByRole('button', { name: 'Full screen', exact: true });
	// In the town's top right corner, as on Public Town.
	const box = (await town.boundingBox())!;
	const corner = (await fullScreen.boundingBox())!;
	expect(corner.x + corner.width).toBeGreaterThan(box.x + box.width * 0.85);
	expect(corner.y).toBeLessThan(box.y + box.height * 0.15);
	// A phone with a camera in the screen's top edge (Trevor's Pixel, 2026-10-27: "Unable to
	// close"): the app's status bar strip has height, and must not cover the corner.
	await phone.addStyleTag({ content: ':root { --app-top: 3rem; }' });
	await fullScreen.tap();
	await expect(fullScreen).toHaveAttribute('aria-pressed', 'true');
	const exit = (await fullScreen.boundingBox())!;
	expect(exit.y).toBeGreaterThanOrEqual(48);
	const onTop = await phone.evaluate(
		([x, y]) => !!document.elementFromPoint(x, y)?.closest('[aria-pressed="true"]'),
		[exit.x + exit.width / 2, exit.y + exit.height / 2]
	);
	expect(onTop).toBe(true);
	// Nor does the strip draw over the top of the part that fills the screen.
	const stripCovered = await phone.evaluate(
		() => !document.elementFromPoint(innerWidth / 2, 8)?.closest('[data-filled]')
	);
	expect(stripCovered).toBe(false);
	// The corner's buttons, stepped down past the camera, sit over no seat, and the tray's
	// handle under none (Trevor's Pixel, 2026-11-10: the buttons covered the Apothecary and the
	// Gravedigger's Know). Known, as on the board (nothing-covered.e2e.ts): the clear edge of the
	// handle's tap target reaches over the top of the token under it.
	await expectNothingCovered(
		phone,
		town,
		testInfo.project.name === 'phone'
			? ['<button.reminder> "Citizen reminder" covered by <button.handle> "Every reminder"']
			: []
	);
	// The whole screen, under the camera too; only the text and controls step in, clear of the
	// camera and the rounded corners (Trevor, 2026-10-27: "moving out text and controls").
	const filled = (await town.boundingBox())!;
	const screen = phone.viewportSize()!;
	expect(Math.round(filled.x)).toBe(0);
	expect(Math.round(filled.y)).toBe(0);
	expect(Math.round(filled.width)).toBe(screen.width);
	expect(Math.round(filled.height)).toBe(screen.height);
	expect(screen.width - (exit.x + exit.width)).toBeGreaterThanOrEqual(12);
	const title = (await phone.getByTestId('script-title').boundingBox())!;
	expect(title.x).toBeGreaterThanOrEqual(12);
	expect(screen.height - (title.y + title.height)).toBeGreaterThanOrEqual(12);
	// A seat's sheet still opens over it.
	await phone.getByTestId('grim-seat').nth(2).tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 3 · Seat 3' });
	await expect(sheet.getByTestId('seat-note')).toBeVisible();
	await phone.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await expect(fullScreen).toHaveAttribute('aria-pressed', 'true');
	await fullScreen.tap();
	await expect(fullScreen).toHaveAttribute('aria-pressed', 'false');
	await expect.poll(() => phone.evaluate(() => !!document.fullscreenElement)).toBe(false);
	expect(Math.round((await town.boundingBox())!.height)).toBeLessThan(screen.height);
	await phoneContext.close();
});

test('a player puts reminder tokens on seats in their own Grim', async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-26): "Reminder tokens for players to use". Any reminder of the script's
	// characters, since a player can't see which are in play; kept on the phone for the game.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	// A guess on another seat puts its character first (Trevor, 2026-10-26: "search and guess").
	await phone.getByTestId('grim-seat').nth(3).tap();
	await phone
		.getByRole('dialog', { name: 'Seat 4 · Seat 4' })
		.getByRole('button', { name: 'Card Reader', exact: true })
		.tap();
	await phone.keyboard.press('Escape');
	const seat = phone.getByTestId('grim-seat').nth(1);
	// From the tray only (Trevor, 2026-10-29), docked at the town's foot as the Storyteller's
	// bank is (Trevor, 2026-10-31: one tray), with no button of its own in the grim's controls.
	await expect(phone.getByTestId('reminder-bin-button')).toHaveCount(0);
	const tray = phone.getByRole('list', { name: 'Reminder bank' });
	await expect(tray.getByRole('button', { name: 'Red Herring reminder' })).toBeVisible();
	await expect(phone.getByTestId('bank-guesses')).toHaveText('Your guesses');
	// Pulled up by the same handle bar: the characters guessed first, then the rest of the
	// script, then the generic ∞.
	await phone.getByRole('button', { name: 'Every reminder' }).tap();
	const bin = phone.getByTestId('reminder-bin');
	const lists = bin.getByRole('list');
	await expect(lists).toHaveCount(3);
	for (const [i, name] of ['Your guesses', 'On the script', '∞'].entries())
		await expect(lists.nth(i)).toHaveAccessibleName(name);
	await expect(
		bin
			.getByRole('list', { name: 'Your guesses' })
			.getByRole('button', { name: 'Red Herring reminder' })
	).toBeVisible();
	// The search finds a token by its character's name or its own words.
	const search = bin.getByRole('searchbox', { name: 'Search reminders' });
	await expect(search).not.toBeFocused();
	await search.fill('poison');
	await expect(bin.getByTestId('board-reminder')).toHaveCount(1);
	await search.fill('');
	// A tap, then the seat it goes on: the tray lowers to its row while the token is in hand.
	await bin.getByRole('button', { name: 'Poisoned reminder' }).tap();
	await expect(phone.getByTestId('reminder-in-hand')).toBeVisible();
	await expect(bin).toBeHidden();
	// Not an ∞ token: no ⋯ (Trevor, 2026-10-31), only About on a tap and × to put it down.
	await expect(
		phone.getByTestId('reminder-in-hand').getByRole('button', { name: 'More reminder actions' })
	).toHaveCount(0);
	await phone
		.getByTestId('reminder-in-hand')
		.getByRole('button', { name: 'About this reminder' })
		.tap();
	const about = phone.getByRole('dialog', { name: 'Poisoned' });
	await expect(about.locator('.ring-row')).toContainText('Apothecary');
	await expect(about).not.toContainText(/From\s*Apothecary/);
	await phone.keyboard.press('Escape');
	await expect(about).toBeHidden();
	await expect(phone.getByTestId('reminder-in-hand')).toBeVisible();
	await seat.tap();
	await expect(phone.getByTestId('reminder-in-hand')).toBeHidden();
	// Or dragged onto one from the pulled-up tray, which drops back to its row on the way.
	await phone.getByRole('button', { name: 'Every reminder' }).tap();
	const protect = bin.getByRole('button', { name: 'Dead reminder', exact: true });
	const from = (await protect.boundingBox())!;
	const to = (await phone.getByTestId('grim-seat').nth(2).boundingBox())!;
	await phone.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await phone.mouse.down();
	await phone.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 20, { steps: 6 });
	await phone.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
	await phone.mouse.up();
	await expect(phone.getByTestId('grim-seat').nth(2)).toHaveAttribute(
		'aria-label',
		'Seat 3: Seat 3, your reminders: Dead'
	);
	// Let go, it stays down in its row (Trevor, 2026-11-02: back to its closed state).
	await expect(bin).toBeHidden();
	// The seat's sheet lists them, with none to add there.
	await seat.tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 2 · Seat 2' });
	await expect(sheet.getByTestId('seat-reminders')).toContainText('Poisoned');
	await phone.keyboard.press('Escape');
	await expect(seat).toHaveAttribute('aria-label', 'Seat 2: Seat 2, your reminders: Poisoned');
	// On its seat, not in the tray, which holds one too.
	const token = phone
		.getByTestId('player-grim')
		.locator('.chip-slot')
		.getByRole('button', { name: 'Poisoned reminder' });
	await expect(token).toHaveCount(1);
	// With the board's line back to its seat (Trevor, 2026-10-29), by the player's own choice.
	const lines = phone.getByTestId('player-grim').locator('line[data-tether="2"]');
	await expect(lines).toHaveCount(1);
	await phone.evaluate(() => {
		const key = 'grim-games:player-settings:v1';
		const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
		localStorage.setItem(key, JSON.stringify({ ...saved, reminderLines: 'held' }));
	});

	// Kept on this phone for the game.
	await phone.reload();
	await openTab(phone, 'Grim');
	await expect(token).toHaveCount(1);
	// "While held": only while a finger is on the seat or its reminder.
	await expect(lines).toHaveCount(0);
	const box = (await seat.boundingBox())!;
	await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await phone.mouse.down();
	await expect(lines).toHaveCount(1);
	await phone.mouse.up();
	await expect(lines).toHaveCount(0);
	await phone.keyboard.press('Escape');
	// A tap on the token picks it up, as on the board (Trevor, 2026-10-31: not the seat's
	// reminders); a seat tapped next moves it there, and the tray takes it back off.
	await token.tap();
	await expect(phone.getByTestId('reminder-in-hand')).toBeVisible();
	await expect(phone.getByRole('dialog')).toHaveCount(0);
	await phone.getByTestId('grim-seat').nth(5).tap();
	await expect(phone.getByTestId('grim-seat').nth(5)).toHaveAttribute(
		'aria-label',
		'Seat 6: Seat 6, your reminders: Poisoned'
	);
	await expect(seat).toHaveAttribute('aria-label', 'Seat 2: Seat 2');
	// Or dragged onto another seat, as on the board (Trevor, 2026-11-01).
	const fromBox = (await token.boundingBox())!;
	const dest = (await phone.getByTestId('grim-seat').nth(3).boundingBox())!;
	await phone.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
	await phone.mouse.down();
	await phone.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2 + 20, { steps: 6 });
	await phone.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, { steps: 4 });
	await phone.mouse.up();
	await expect(phone.getByTestId('grim-seat').nth(3)).toHaveAttribute(
		'aria-label',
		/your reminders: Poisoned$/
	);
	await expect(phone.getByTestId('grim-seat').nth(5)).toHaveAttribute(
		'aria-label',
		'Seat 6: Seat 6'
	);
	await token.tap();
	await phone.getByRole('list', { name: 'Reminder bank' }).tap({ position: { x: 4, y: 4 } });
	await expect(phone.getByTestId('reminder-in-hand')).toBeHidden();
	await expect(token).toHaveCount(0);
	await phoneContext.close();
});

test("a player puts generic tokens with numbers or notes on their own Grim's seats", async ({
	page,
	browser
}, testInfo) => {
	// Storyteller and phone both load, then six token taps and edits, with no single slow step:
	// on CI's tablet project the walk takes 26-29 s of its 30 s (PR #1673's run 50141410235 timed
	// out on both tries, after its last check had passed).
	test.slow();
	// Trevor (2026-10-26): "Give them access to the generic token reminders for those 1/2/3
	// custom note ones". The Storyteller's ∞ token, as many as wanted, each with its own text.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	// Two from the tray's ∞, then each given its words from the seat's reminders.
	const third = phone.getByTestId('grim-seat').nth(2);
	const generic = phone
		.getByRole('list', { name: 'Reminder bank' })
		.getByRole('button', { name: 'Generic reminder' });
	await generic.scrollIntoViewIfNeeded();
	for (let n = 0; n < 2; n++) {
		await generic.tap();
		await third.tap();
	}
	// An ∞ in hand has its ✎ (Trevor, 2026-11-10): its words before it goes on.
	await generic.tap();
	const hand = phone.getByTestId('reminder-in-hand');
	await hand.getByRole('button', { name: 'Edit token' }).tap();
	await phone.getByTestId('reminder-note').fill('7');
	// Enter confirms (Trevor, 2026-11-10, option B).
	await phone.getByTestId('reminder-note').press('Enter');
	await phone.getByTestId('grim-seat').nth(5).tap();
	await expect(phone.getByTestId('grim-seat').nth(5)).toHaveAttribute(
		'aria-label',
		/your reminders: 7$/
	);
	// Each given its words from the seat's sheet: a tap on a token opens its About, as on the
	// board's sheet (Trevor, 2026-11-01), whose pencil edits an ∞ token's look.
	await third.tap();
	const row = phone.getByTestId('seat-reminders');
	const text = phone.getByTestId('reminder-note');
	for (const [n, words] of ['1', '2'].entries()) {
		await row.getByRole('button').nth(n).tap();
		await phone.getByRole('button', { name: 'Edit token' }).tap();
		await text.fill(words);
		await text.press('Enter');
		await expect(text).toBeHidden();
		await phone.keyboard.press('Escape');
	}
	await expect(row.getByRole('button')).toHaveCount(2);
	await expect(row.getByRole('button').nth(0)).toHaveAccessibleName('Generic reminder: 1');
	await expect(row.getByRole('button').nth(1)).toHaveAccessibleName('Generic reminder: 2');
	// Its About takes it off the seat, as the board's red trash does.
	await row.getByRole('button').first().tap();
	await phone.getByRole('button', { name: 'Remove reminder' }).tap();
	await expect(row.getByRole('button')).toHaveCount(1);
	await expect(row.getByRole('button')).toHaveAccessibleName('Generic reminder: 2');
	await phone.keyboard.press('Escape');
	const placed = phone
		.getByTestId('player-grim')
		.locator('.chip-slot')
		.filter({ has: phone.getByRole('button', { name: 'Generic reminder: 2' }) });
	await expect(placed).toHaveCount(1);
	// Kept on this phone for the game.
	await phone.reload();
	await openTab(phone, 'Grim');
	await expect(placed).toHaveCount(1);
	await phoneContext.close();
});

test("a player's tray has the bank's # token, its number picked in hand", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-11-06): "Player view doesn't have number tokens?" The tray draws the
	// bank's own generic tokens (FIXED_GENERIC_ITEMS), so the # token (plan M35) is there too.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	const number = phone
		.getByRole('list', { name: 'Reminder bank' })
		.getByRole('button', { name: 'Number token' });
	await number.scrollIntoViewIfNeeded();
	await expect(number.locator('[data-symbol="#"]')).toHaveText('#');
	// Tapped, it lands showing 1, as the bank's does; never used up.
	const third = phone.getByTestId('grim-seat').nth(2);
	await number.tap();
	await third.tap();
	await expect(third).toHaveAttribute('aria-label', /your reminders: 1$/);
	await expect(number).toHaveCount(1);
	// Held, its pill picks the number (plan M48) before it goes on.
	await number.tap();
	await pickNumber(phone.getByTestId('reminder-in-hand'), 'Number', 4);
	const sixth = phone.getByTestId('grim-seat').nth(5);
	await sixth.tap();
	await expect(sixth).toHaveAttribute('aria-label', /your reminders: 4$/);
	const placed = phone
		.getByTestId('player-grim')
		.locator('.chip-slot > [data-testid="board-reminder"][aria-label="Number 4"]');
	await expect(placed.locator('[data-symbol="#4"]')).toHaveText('4');
	// Picked up off its seat, its number changes in place.
	await placed.tap();
	await pickNumber(phone.getByTestId('reminder-in-hand'), 'Number', 7);
	await expect(sixth).toHaveAttribute('aria-label', /your reminders: 7$/);
	await phoneContext.close();
});

test("a seat's three guesses share its token in thirds, and a tap on it opens the sheet", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-11-13), picked from mockups: every guess on the token at once, split so
	// each icon sits whole in its own slice, rather than one guess and a pill to cycle.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	const seat = phone.getByTestId('grim-seat').first();
	await seat.tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 1 · Seat 1' });
	for (const name of ['Piano Player', 'Peeping Tom', 'Outlaw'])
		await sheet.getByRole('button', { name, exact: true }).tap();
	await phone.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	const slices = seat.getByTestId('guess-slice');
	await expect(slices).toHaveCount(3);
	const token = (await seat.getByTestId('split-guesses').boundingBox())!;
	const middle = { x: token.x + token.width / 2, y: token.y + token.height / 2 };
	const icons = [];
	for (const [i, name] of ['Outlaw', 'Peeping Tom', 'Piano Player'].entries()) {
		const icon = slices.nth(i).getByRole('img', { name });
		await expect(icon).toBeVisible();
		const box = (await icon.boundingBox())!;
		// Whole inside the token.
		expect(box.x, name).toBeGreaterThanOrEqual(token.x);
		expect(box.y, name).toBeGreaterThanOrEqual(token.y);
		expect(box.x + box.width, name).toBeLessThanOrEqual(token.x + token.width);
		expect(box.y + box.height, name).toBeLessThanOrEqual(token.y + token.height);
		icons.push({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
	}
	// The newest on top, the next bottom right, the oldest bottom left.
	expect(icons[0].y).toBeLessThan(middle.y);
	expect(icons[1].x).toBeGreaterThan(middle.x);
	expect(icons[1].y).toBeGreaterThan(middle.y);
	expect(icons[2].x).toBeLessThan(middle.x);
	expect(icons[2].y).toBeGreaterThan(middle.y);

	// No pill to cycle: a tap anywhere on the token opens the sheet, listing every guess.
	await seat.tap();
	await expect(sheet.getByTestId('seat-guesses').getByRole('button')).toHaveCount(3);

	// A type or alignment guess in a slice is its word alone, with no token circle round it,
	// as a character there is its icon alone (Trevor, 2026-11-14).
	await sheet.getByTestId('seat-guesses').getByRole('button', { name: 'Peeping Tom' }).tap();
	await sheet.locator('[data-guess-key="type:townsfolk"]').tap();
	await phone.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	const word = slices.first().getByRole('img', { name: 'Citizen' });
	await expect(word).toBeVisible();
	await expect(slices.first().locator('[data-token-face]')).toHaveCount(0);
	const wordBox = (await word.boundingBox())!;
	expect(wordBox.x).toBeGreaterThanOrEqual(token.x);
	expect(wordBox.x + wordBox.width).toBeLessThanOrEqual(token.x + token.width);
	await phoneContext.close();
});

test("a seat's guesses in its sheet all stay on the screen, with no None to pick", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-31): "character guesses run off the right side and I cannot see them".
	// Three long names share the sheet's one Guesses line, each ending in "…" if it must.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	await phone.getByTestId('grim-seat').first().tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 1 · Seat 1' });
	// Deselecting a character takes its guess off, so the picker has no None (Trevor, 2026-10-31).
	await expect(sheet.getByTestId('picker-none')).toHaveCount(0);
	const picker = sheet.getByTestId('character-picker');
	for (const name of ['Card Reader', 'Right Hand', 'Telegraph Operator'])
		await picker.getByRole('button', { name, exact: true }).tap();
	const chips = sheet.getByTestId('seat-guesses').getByRole('button');
	await expect(chips).toHaveCount(3);
	await sheet.getByTestId('seat-guesses').scrollIntoViewIfNeeded();
	if (process.env.GUESS_SHOT)
		await sheet.screenshot({ path: `${process.env.GUESS_SHOT}-${testInfo.project.name}.png` });
	const edge = (await sheet.getByTestId('seat-guesses').boundingBox())!;
	for (let i = 0; i < 3; i++) {
		const box = (await chips.nth(i).boundingBox())!;
		expect(box.x + box.width, `Guess ${i + 1}`).toBeLessThanOrEqual(edge.x + edge.width + 1);
		await expect(chips.nth(i).locator('img')).toBeVisible();
	}
	// Tapping a chosen character again takes it off.
	await picker.getByRole('button', { name: 'Telegraph Operator', exact: true }).tap();
	await expect(chips).toHaveCount(2);
	// So does tapping it in the Guesses row (Trevor, 2026-11-10); the picker then adds it anew.
	await chips.filter({ hasText: 'Right Hand' }).tap();
	await expect(chips).toHaveCount(1);
	await expect(chips.first()).toContainText('Card Reader');
	await picker.getByRole('button', { name: 'Right Hand', exact: true }).tap();
	await expect(chips).toHaveCount(2);
	await expect(chips.first()).toContainText('Right Hand');
	await phoneContext.close();
});

test("a Ghost Rider the Beast killed shows two votes and no ghost vote on the players' Grim", async ({
	page,
	browser
}, testInfo) => {
	// Everyone learns when the Beast kills the Ghost Rider, who then votes twice on each nomination
	// with no ghost vote to spend; the players'
	// grim says so as the board does.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	const seat = phone.getByTestId('grim-seat').first();
	await expect(seat).toHaveAttribute('aria-label', 'Seat 1: Seat 1');

	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
	await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name: 'Ghost Rider', exact: true }).tap();
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
	// Its death asks to place Has Ability; left off, the votes come from the death's cause.
	await page
		.getByRole('alertdialog', { name: 'Use the Ghost Rider’s ability?' })
		.getByRole('button', { name: 'Cancel', exact: true })
		.tap();
	await expect(seat).toHaveAttribute('aria-label', 'Seat 1: Seat 1, dead, 2 votes per nomination');
	// The skull, as on the board: no ghost to spend.
	await expect(seat.getByTestId('dead-mark')).not.toHaveAttribute('data-vote');

	// Executed instead, the Ghost Rider is just dead, with a ghost vote like anyone.
	await sheet.getByRole('combobox', { name: /^Status:/ }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	await expect(seat).toHaveAttribute('aria-label', 'Seat 1: Seat 1, dead, ghost vote not used');
	await phoneContext.close();
});

test('a player writes notes on a seat from the Grim tab, and the Notes tab lists them', async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-24): "allow players to write notes directly from the grim screen relating
	// to players", which "show up in the notes area", as the Storyteller's per-player notes do.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	const seats = phone.getByTestId('grim-seat');
	await expect(seats).toHaveCount(8);

	await seats.nth(2).tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 3 · Seat 3' });
	// Several titled notes per player, as the game's notes (Trevor, 2026-10-26), each its own
	// row on the seat's sheet (Trevor, 2026-10-31), written where it sits (Trevor, 2026-11-02).
	const notes = sheet.getByTestId('seat-note');
	const cards = noteRows(notes);
	await expect(cards).toHaveCount(0);
	// Kept as focus leaves it, with no Save.
	await addNote(phone, notes, { title: 'Claim', text: 'Claims Card Counter: 1' });
	await expectNotes(notes, ['Claim: Claims Card Counter: 1']);
	await addNote(phone, notes, { text: 'Quiet all day' });
	await expectNotes(notes, ['Untitled: Quiet all day', 'Claim: Claims Card Counter: 1']);
	// A hidden note keeps its title and hides its text, as everywhere else.
	await cards.last().getByRole('button', { name: 'Hide contents' }).tap();
	await expectNotes(notes, ['Untitled: Quiet all day', 'Claim: Hidden']);
	await cards.last().getByRole('button', { name: 'Hide contents' }).tap();
	await expectNotes(notes, ['Untitled: Quiet all day', 'Claim: Claims Card Counter: 1']);
	// Guessed as two characters, both shown after the name on the Notes tab.
	await sheet.getByRole('button', { name: 'Piano Player', exact: true }).tap();
	await sheet.getByRole('button', { name: 'Peeping Tom', exact: true }).tap();
	await phone.keyboard.press('Escape');
	await expect(seats.nth(2).getByTestId('note-mark')).toBeVisible();
	await expect(seats.nth(2)).toHaveAttribute(
		'aria-label',
		'Seat 3: Seat 3, your guess: Peeping Tom, Piano Player, your note'
	);
	// The board's own note mark, which opens the notes straight away, as on the board (Trevor,
	// 2026-10-25: the same icon and the same behaviour).
	await seats.nth(2).getByTestId('note-mark').tap();
	const notesDialog = phone.getByRole('dialog', { name: 'Notes: Seat 3' });
	await expectNotes(notesDialog, ['Untitled: Quiet all day', 'Claim: Claims Card Counter: 1']);
	await expect(sheet).toHaveCount(0);
	await notesDialog.getByRole('button', { name: 'Close' }).tap();

	// The Notes tab has them in one list with the player's own (Trevor, 2026-12-23), each saying
	// whose it is.
	await openNotes(phone);
	const rows = noteRows(phone);
	await expectNotes(phone, ['Untitled: Quiet all day', 'Claim: Claims Card Counter: 1']);
	// The player's name leads, as the one thing about a seat that never changes, then every
	// character the seat is guessed as, all alike (Trevor, 2026-10-27).
	await expect(rows.first().getByTestId('player-badge')).toHaveText('Seat 3');
	const guessed = rows.first().getByTestId('note-guesses').getByRole('img');
	await expect(guessed).toHaveCount(2);
	await expect(guessed.first()).toHaveAccessibleName('Peeping Tom');
	await expect(guessed.last()).toHaveAccessibleName('Piano Player');
	await rewriteNote(phone, rows.last(), 'Claims Card Counter: 0');
	await addNote(phone, phone, { text: 'My own thoughts' });
	await expectNotes(phone, [
		'Untitled: My own thoughts',
		'Untitled: Quiet all day',
		'Claim: Claims Card Counter: 0'
	]);
	await expect(rows.first().getByTestId('player-badge')).toHaveCount(0);
	// With one player chosen, a new note is theirs.
	const filter = phone.getByRole('combobox', { name: 'Show notes on' });
	await filter.tap();
	await phone.getByRole('option', { name: 'Seat 3' }).tap();
	await phone.keyboard.press('Escape');
	await expect(rows).toHaveCount(2);
	await expect(phone.getByTestId('new-note')).toContainText('Seat 3');
	await addNote(phone, phone, { text: 'Voted for Ana' });
	await expect(rows).toHaveCount(3);
	// The ⋯ takes a note back, or gives it to someone else.
	await assignNote(phone, rows.first(), 'Game');
	await expect.poll(async () => (await storedNotes(phone)).length).toBe(2);
	await expectNotes(phone, ['Untitled: Quiet all day', 'Claim: Claims Card Counter: 0']);
	// On this phone only, and kept after a reload, in the order they were written.
	await phone.reload();
	await openNotes(phone);
	await expectNotes(phone, [
		'Untitled: Voted for Ana',
		'Untitled: My own thoughts',
		'Untitled: Quiet all day',
		'Claim: Claims Card Counter: 0'
	]);
	await deleteNoteFromMenu(phone, rows.first());
	await expect(rows).toHaveCount(3);
	await phoneContext.close();
});

test("on a laptop the player's screen shows the script's logo, and the guess sheet scrolls", async ({
	page,
	browser
}, testInfo) => {
	test.skip(testInfo.project.name !== 'tablet', 'A laptop window, once');
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	// A laptop: a mouse or trackpad and a wide window.
	const laptop = await browser.newContext({ viewport: { width: 1366, height: 600 } });
	const phone = await laptop.newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();

	// A trackpad's two-finger scroll moves the guess sheet's characters (Trevor, 2026-10-23).
	await openTab(phone, 'Grim');
	await phone.getByTestId('grim-seat').nth(1).click();
	const sheet = phone.getByRole('dialog', { name: 'Seat 2 · Seat 2' });
	const empath = sheet.getByRole('button', { name: 'Piano Player', exact: true });
	await expect(empath).toBeVisible();
	// The sheet scrolls under a wheel or trackpad. Newer Chrome stopped the scroll at the
	// character list, which had nothing to scroll but kept scrolls to itself (2026-10-23).
	const scrolled = () =>
		empath.evaluate((el) => {
			let b = el.parentElement;
			while (
				b &&
				!(b.scrollHeight > b.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(b).overflowY))
			)
				b = b.parentElement;
			return b ? { top: b.scrollTop, max: b.scrollHeight - b.clientHeight } : undefined;
		});
	const start = (await scrolled())!;
	expect(start).toEqual({ top: 0, max: expect.any(Number) });
	expect(start.max).toBeGreaterThan(0);
	// From the foot of the screen, over the character list, which runs on below it (the rows
	// above the list can push Piano Player itself out of view).
	// The lowest point near the foot that is over one of the list's buttons, whatever rows sit
	// above the list.
	const at = (await empath.boundingBox())!;
	const height = phone.viewportSize()!.height;
	let foot = 0;
	await expect
		.poll(async () => {
			foot = await phone.evaluate(
				([x, h]) => {
					for (let y = h * 0.95; y > h * 0.7; y -= 4)
						if (document.elementFromPoint(x, y)?.closest('[role="dialog"] button')) return y;
					return 0;
				},
				[at.x + at.width / 2, height]
			);
			return foot > 0;
		})
		.toBe(true);
	await phone.mouse.move(at.x + at.width / 2, foot);
	await phone.mouse.wheel(0, start.max + 200);
	await expect.poll(async () => (await scrolled())!.top).toBeGreaterThanOrEqual(start.max - 1);
	await laptop.close();
});

test("a player's pane beside the grim fills the screen with Full width, and Escape puts it back", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-12-18): "yes" to a full-width Script during a game on a laptop.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();
	const toolbar = phone.getByRole('toolbar', { name: 'Your grim' });
	await expect(toolbar).toBeVisible();
	const full = toolbar.getByRole('button', { name: 'Full width', exact: true });
	if (testInfo.project.name === 'phone') {
		// A phone's pane already fills the screen over the grim, from the bar along the bottom.
		await expect(full).toHaveCount(0);
		await context.close();
		return;
	}

	const over = phone.getByTestId('player-screen-over');
	const script = phone.getByTestId('player-pane-script');
	await expect(script).toBeVisible();
	await expect(over).toHaveCount(0);
	const beside = (await script.boundingBox())!;
	await full.tap();
	await expect(full).toHaveAttribute('aria-pressed', 'true');
	await expect(over).toBeVisible();
	await expect(script).toBeVisible();
	// The whole width, under the toolbar, which stays in use; the grim under it is out of reach.
	const wide = (await script.boundingBox())!;
	expect(wide.width).toBeGreaterThan(phone.viewportSize()!.width * 0.9);
	expect(wide.width * wide.height).toBeGreaterThan(beside.width * beside.height * 1.3);
	const bar = (await toolbar.boundingBox())!;
	expect(wide.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
	await expect(phone.locator('[inert] [data-testid="player-grim"]')).toHaveCount(1);
	// Its views still change, and Escape puts the pane back beside the grim.
	await openTab(phone, 'Night');
	await expect(phone.getByTestId('player-pane-night')).toBeVisible();
	await expect(over).toBeVisible();
	await phone.keyboard.press('Escape');
	await expect(over).toHaveCount(0);
	await expect(full).toHaveAttribute('aria-pressed', 'false');
	await expect(phone.getByTestId('player-pane-night')).toBeVisible();
	await expect(phone.locator('[inert] [data-testid="player-grim"]')).toHaveCount(0);
	// The button puts it back too.
	await full.tap();
	await expect(over).toBeVisible();
	await full.tap();
	await expect(over).toHaveCount(0);
	await context.close();
});

// The room tells the Storyteller's device about a look once. Told while no board was open, right
// after the app loaded, the seat never got it, however long the board stayed open afterwards.
test('a frame picked while the board is closed is on the seat once it opens @data-check', async ({
	page,
	browser
}, testInfo) => {
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex Kim');
	await phone.keyboard.press('Escape');
	await expect(page.getByTestId('status-players')).toHaveText('1 player');
	await nameSeat(page, 3, 'Alex Kim');
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');
	const seat = page.locator('[data-testid="seat"][aria-label^="Seat 3: Alex Kim"]');
	await expect(seat.getByTestId('avatar-face')).toHaveText('AK');

	const told = page.waitForEvent('websocket').then((socket) =>
		socket.waitForEvent('framereceived', {
			predicate: ({ payload }) => String(payload).includes(OLIVE_DEMON)
		})
	);
	// The vote page opens this device's room, with no game on the table.
	await page.goto('/room-vote');
	await phone.evaluate((frame) => {
		const key = 'grim-games:player-settings:v1';
		const settings = JSON.parse(localStorage.getItem(key) ?? '{}');
		localStorage.setItem(key, JSON.stringify({ ...settings, frame }));
	}, OLIVE_DEMON);
	await phone.reload();
	await told;
	await goTo(page, 'Play', 'Join Game');
	await page.getByRole('link', { name: /First Round/ }).tap();
	await expect(seat.locator(`svg[data-frame="${OLIVE_DEMON}"]`)).toBeAttached();
	await phoneContext.close();
});

test("a player's initials and frame go on their seat, until a guess covers their avatar", async ({
	page,
	browser
}, testInfo) => {
	// Plan R6 (Trevor, 2026-10-22: "avatar is default"; 2026-10-23: "Initials for now") and L4
	// (players pick their frame with their avatar).
	// About 16 s alone and over the 30 s default beside other tests.
	test.slow();
	// The frame grows in on the seat, which takes motion on.
	await withMotion(page);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	const you = await seatSheet(phone);
	// Initials are always on, with no switch (Trevor, 2026-10-25).
	await expect(you.getByText('Initials on your seat', { exact: true })).toHaveCount(0);
	await setPlayerName(phone, 'Alex Kim');
	await phone.keyboard.press('Escape');
	await expect(page.getByTestId('status-players')).toHaveText('1 player');
	await nameSeat(page, 3, 'Alex Kim');
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');
	await expectSettingsNamed(phone, 'Alex Kim');

	// On the board: the seat has no character yet, so the initials are its face.
	const seat = page.locator('[data-testid="seat"][aria-label^="Seat 3: Alex Kim"]');
	await expect(seat.getByTestId('avatar-face')).toHaveText('AK');

	// The frame (picked in Settings > Player, e2e/frames.e2e.ts) goes when the phone connects,
	// and grows in on the seat as it arrives (Trevor, 2026-10-27).
	await page.evaluate(() => {
		(window as unknown as { grew: boolean }).grew = false;
		new MutationObserver(() => {
			if (document.querySelector('[data-testid="seat"] [data-growing]')) {
				(window as unknown as { grew: boolean }).grew = true;
			}
		}).observe(document.body, { subtree: true, childList: true, attributes: true });
	});
	await phone.evaluate((frame) => {
		const key = 'grim-games:player-settings:v1';
		const settings = JSON.parse(localStorage.getItem(key) ?? '{}');
		localStorage.setItem(key, JSON.stringify({ ...settings, frame }));
	}, OLIVE_DEMON);
	await phone.reload();
	await expect(seat.locator(`svg[data-frame="${OLIVE_DEMON}"]`)).toBeAttached();
	await expect(seat.getByTestId('avatar-face')).toHaveText('AK');
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { grew: boolean }).grew))
		.toBe(true);
	await expect(seat.locator('[data-growing]')).toHaveCount(0);

	// Every phone at the table sees it, until the player guesses the seat: then the guess is
	// on the token, and the avatar stays in the sheet's header (Trevor, 2026-11-13).
	await openTab(phone, 'Grim');
	const mine = phone.getByTestId('grim-seat').nth(2);
	await expect(mine.getByTestId('avatar-face')).toHaveText('AK');
	await mine.tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 3 · Alex Kim' });
	// The player's avatar, left of the seat's name (Trevor, 2026-10-27).
	await expect(sheet.getByTestId('sheet-avatar')).toHaveText('AK');
	const avatarBox = (await sheet.getByTestId('sheet-avatar').boundingBox())!;
	const titleBox = (await sheet.getByText('Seat 3 · Alex Kim', { exact: true }).boundingBox())!;
	expect(avatarBox.x + avatarBox.width).toBeLessThanOrEqual(titleBox.x);
	const empath = sheet.getByRole('button', { name: 'Piano Player', exact: true });
	await empath.scrollIntoViewIfNeeded();
	await expect(empath).toBeInViewport();
	await empath.tap();
	// The sheet's Guesses row holds the guess only, and the avatar stays in the header.
	const listed = sheet.getByTestId('seat-guesses').getByRole('button');
	await expect(listed).toHaveCount(1);
	await expect(listed.first()).toContainText('Piano Player');
	await expect(sheet.getByTestId('sheet-avatar')).toHaveText('AK');
	await phone.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(mine).toHaveAttribute('aria-label', /your guess: Piano Player/);
	await expect(mine).toHaveAttribute('data-guess', 'true');
	await expect(mine.getByTestId('avatar-face')).toHaveCount(0);
	// Taking the guess off brings the avatar back.
	await mine.tap();
	await listed.first().tap();
	await phone.keyboard.press('Escape');
	await expect(mine.getByTestId('avatar-face')).toHaveText('AK');
	await phoneContext.close();
});

test("a player's avatar opens their profile, never their character, on the board and on phones", async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-10-28: "allow clicking avatar on player board to see the avatar larger, and
	// other information about that PLAYER, not the character".
	test.slow();
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await seatSheet(phone);
	await setPlayerName(phone, 'Alex Kim');
	await phone.keyboard.press('Escape');
	await phone.evaluate(() => {
		const key = 'grim-games:player-settings:v1';
		const settings = JSON.parse(localStorage.getItem(key) ?? '{}');
		// Their tag-line and a detail (Trevor, 2026-11-01), which the room shares with the look.
		localStorage.setItem(
			key,
			JSON.stringify({
				...settings,
				frame: 'ring-gold~m_pulse_1.8__0.05__',
				pronouns: 'they/them',
				flavour: 'Here for the bluffs.',
				details: [{ label: 'Favorite script', text: 'First Round' }]
			})
		);
	});
	await phone.reload();
	await expect(page.getByTestId('status-players')).toHaveText('1 player');
	await nameSeat(page, 3, 'Alex Kim');
	const seat = page.locator('[data-testid="seat"][aria-label^="Seat 3: Alex Kim"]');
	await expect(seat.locator('svg[data-frame="ring-gold~m_pulse_1.8__0.05__"]')).toBeAttached();

	// The Storyteller gives the seat a character, so the avatar moves to its corner mark.
	await seat.tap();
	const seatDrawer = page.locator('[data-scope="drawer"][data-part="content"]');
	await seatDrawer.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Alex Kim' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seatDrawer).toBeHidden();

	/**
	 * The profile shows the player: their avatar in their laurel, their tag-line and details,
	 * and no rows for what they didn't set (Trevor, 2026-11-01: no "Laurel None").
	 */
	async function expectProfile(on: Page) {
		const profile = on.getByRole('dialog', { name: 'Alex Kim they/them', exact: true });
		await expect(profile.getByTestId('player-profile')).toBeVisible();
		await expect(profile.getByTestId('avatar-face')).toHaveText('AK');
		const big = (await profile.getByTestId('avatar-face').boundingBox())!;
		expect(big.width).toBeGreaterThan(100);
		await expect(profile.locator('svg[data-frame="ring-gold~m_pulse_1.8__0.05__"]')).toBeAttached();
		await expect(profile.getByTestId('player-profile-pronouns')).toHaveText('they/them');
		await expect(profile.getByTestId('player-profile-tagline')).toHaveText('Here for the bluffs.');
		await expect(profile.getByTestId('player-profile-detail')).toHaveText([
			/Favorite script\s*First Round/
		]);
		await expect(profile).not.toContainText('None');
		await expect(profile).not.toContainText('Piano Player');
		await on.keyboard.press('Escape');
		await expect(profile).toBeHidden();
	}

	// On the board, a tap on the avatar mark opens the profile, not the seat sheet.
	const mark = seat.getByTestId('avatar-mark');
	await expect(mark).toBeVisible();
	await mark.tap();
	await expectProfile(page);
	await expect(seatDrawer).toBeHidden();

	// On the phone, the avatar in the seat's sheet opens the same profile.
	await openTab(phone, 'Grim');
	await phone.getByTestId('grim-seat').nth(2).tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 3 · Alex Kim' });
	const avatar = sheet.getByRole('button', { name: 'Profile: Alex Kim' });
	const box = (await avatar.boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
	await avatar.tap();
	await expectProfile(phone);
	await expect(sheet).toBeVisible();
	await phoneContext.close();
});

/** A small wide PNG, red on the left and blue on the right, as a picture from a phone. */
const PICTURE = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAABAAAAAICAIAAAB/FOjAAAAAF0lEQVR4nGP4z8CAFeEQ/o9LeFQDRRoApTd/gRs1jBkAAAAASUVORK5CYII=',
	'base64'
);

// A tester had no photo to use (Trevor, 2026-12-22); any icon goes on any colour (2026-12-24).
test('a ready-made picture takes the chosen colour and is kept with one tap', async ({ page }) => {
	await page.goto('/profile');
	const picture = page.getByTestId('avatar-picture');
	const sheet = page.getByRole('dialog', { name: 'Ready-made pictures' });
	const openSheet = async () => {
		await picture.getByRole('button', { name: 'Edit profile picture' }).tap();
		await page.getByRole('menuitem', { name: 'Choose a ready-made picture' }).tap();
	};
	/** The kept picture's corner, where only the disc's colour is. */
	const corner = () =>
		page.evaluate(async () => {
			const kept = new Image();
			kept.src = localStorage.getItem('grim-games:player-picture:v1')!;
			await kept.decode();
			const canvas = Object.assign(document.createElement('canvas'), { width: 4, height: 4 });
			const context = canvas.getContext('2d')!;
			context.drawImage(kept, 0, 0);
			return [...context.getImageData(1, 1, 1, 1).data].slice(0, 3);
		});
	/** A saved picture is compressed, so a colour comes back a shade off. */
	const expectCorner = async (colour: number[]) => {
		const got = await corner();
		colour.forEach((part, i) => expect(Math.abs(got[i] - part)).toBeLessThan(8));
	};

	await openSheet();
	await sheet.locator('[data-part="item"]', { hasText: 'Purple' }).tap();
	await sheet.getByRole('button', { name: 'Fish' }).tap();
	await expect(sheet).toBeHidden();
	await expect(picture.getByTestId('avatar-face')).toHaveAttribute('data-picture', 'true');
	await expectCorner([0x4b, 0x3a, 0x72]);

	// The colour is still chosen next time, and any other colour can be.
	await page.reload();
	await expect(picture.getByTestId('avatar-face')).toHaveAttribute('data-picture', 'true');
	await openSheet();
	await expect(sheet.getByRole('radio', { name: 'Purple' })).toBeChecked();
	await sheet.getByLabel('Custom colour').fill('#336699');
	await sheet.getByRole('button', { name: 'Cat' }).tap();
	await expect(sheet).toBeHidden();
	await expectCorner([0x33, 0x66, 0x99]);
});

test("a player's own picture goes on their seat, and a report lets the Storyteller remove it for the game", async ({
	page,
	browser
}, testInfo) => {
	// Three devices, a crop, a report and its verdict: longer than one screen's test.
	test.setTimeout(60_000);
	// Trevor, 2026-10-27: "allow setting users profile/icon in the player settings ... under ...,
	// put report image ... the storyteller ... can either decide to let it stand, or to
	// remove/revoke avatar for that game".
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	// Alex picks a picture in the player screen's own settings, beside their name.
	const alexContext = await browser.newContext({ ...testInfo.project.use });
	const alex = await alexContext.newPage();
	await alex.goto(`/join/${code}`);
	const you = await seatSheet(alex);
	const picture = you.getByTestId('avatar-picture');
	// A pencil on the token is its only control (Trevor, 2026-11-16): a menu whose Move and
	// Remove wait for a picture.
	await picture.getByRole('button', { name: 'Edit profile picture' }).tap();
	await expect(alex.getByRole('menuitem', { name: 'Remove picture' })).toBeDisabled();
	await expect(alex.getByRole('menuitem', { name: 'Choose a photo' })).toBeEnabled();
	await alex.keyboard.press('Escape');
	await picture.getByLabel('Picture for your seat').setInputFiles({
		name: 'me.png',
		mimeType: 'image/png',
		buffer: PICTURE
	});
	// The crop screen (Trevor, 2026-10-27: "identify the exact contours of the picture"): the
	// middle first; a drag to the right shows its left, and Save keeps that part.
	const crop = alex.getByRole('dialog', { name: 'Your picture' });
	const area = crop.getByTestId('avatar-crop');
	const shown = area.locator('img');
	await expect(shown).toHaveAttribute('style', /left: -50%/);
	const box = (await area.boundingBox())!;
	const y = box.y + box.height / 2;
	await area.dispatchEvent('pointerdown', { pointerId: 1, clientX: box.x + 10, clientY: y });
	await area.dispatchEvent('pointermove', {
		pointerId: 1,
		clientX: box.x + box.width,
		clientY: y
	});
	await area.dispatchEvent('pointerup', { pointerId: 1, clientX: box.x + box.width, clientY: y });
	await expect(shown).toHaveAttribute('style', /left: 0%/);
	await crop.getByRole('button', { name: 'Save' }).tap();
	await expect(crop).toBeHidden();
	await expect(picture.getByTestId('avatar-face')).toHaveAttribute('data-picture', 'true');
	await picture.getByRole('button', { name: 'Edit profile picture' }).tap();
	await expect(alex.getByRole('menuitem', { name: 'Remove picture' })).toBeEnabled();
	await alex.keyboard.press('Escape');
	// Only the left half, red, was kept.
	const kept = await picture
		.getByTestId('avatar-face')
		.locator('img')
		.evaluate((img) => {
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = 1;
			const context = canvas.getContext('2d')!;
			const image = img as HTMLImageElement;
			context.drawImage(image, image.naturalWidth - 1, 0, 1, 1, 0, 0, 1, 1);
			return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
		});
	expect(kept[0]).toBeGreaterThan(200);
	expect(kept[2]).toBeLessThan(60);
	// A tap on the picture opens the crop screen again on the whole picture, where it was left
	// (Trevor, 2026-10-27: "clicking on picture in player settings to preview and edit crop").
	await picture.getByRole('button', { name: 'Edit profile picture' }).tap();
	await alex.getByRole('menuitem', { name: 'Move or zoom' }).tap();
	await expect(crop).toBeVisible();
	await expect(shown).toHaveAttribute('style', /left: 0%/);
	await expect(shown).toHaveAttribute('style', /width: 200%/);
	await crop.getByRole('button', { name: 'Cancel' }).tap();
	await expect(crop).toBeHidden();
	await setPlayerName(alex, 'Alex Kim');
	await alex.keyboard.press('Escape');
	await expect(page.getByTestId('status-players')).toHaveText('1 player');
	await nameSeat(page, 3, 'Alex Kim');

	// The board and every phone show it in place of the initials.
	const seat = page.locator('[data-testid="seat"][aria-label^="Seat 3: Alex Kim"]');
	await expect(seat.getByTestId('avatar-face')).toHaveAttribute('data-picture', 'true');
	await expect(seat.getByTestId('avatar-face').locator('img')).toBeVisible();

	const samContext = await browser.newContext({ ...testInfo.project.use });
	const sam = await samContext.newPage();
	await sam.goto(`/join/${code}`);
	await openTab(sam, 'Grim');
	const alexSeat = sam.getByTestId('grim-seat').nth(2);
	await expect(alexSeat.getByTestId('avatar-face')).toHaveAttribute('data-picture', 'true');

	// A seat with no picture has nothing to report; Alex's has.
	await sam.getByTestId('grim-seat').first().tap();
	let sheet = sam.getByRole('dialog', { name: 'Seat 1 · Seat 1' });
	await sheet.getByRole('button', { name: 'More for this seat' }).tap();
	await expect(sam.getByRole('menuitem', { name: 'Report picture' })).toBeDisabled();
	await sam.keyboard.press('Escape');
	await sam.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await alexSeat.tap();
	sheet = sam.getByRole('dialog', { name: 'Seat 3 · Alex Kim' });
	await sheet.getByRole('button', { name: 'More for this seat' }).tap();
	await sam.getByRole('menuitem', { name: 'Report picture' }).tap();
	await sheet.getByRole('button', { name: 'More for this seat' }).tap();
	await expect(sam.getByRole('menuitem', { name: 'Picture reported' })).toBeDisabled();
	await sam.keyboard.press('Escape');

	// The report waits in Alex's chat with the Storyteller (Trevor, 2026-10-27: "Combine into a
	// communication menu"; 2026-12-17: chat takes over messaging), where the picture is removed
	// for this game.
	const report = (await playerChat(page, 'Alex Kim')).getByTestId('chat-report');
	await expect(report).toContainText('Picture reported by 1 player');
	await expect(report.getByRole('img', { name: "Alex Kim's picture" })).toBeVisible();
	await report.getByRole('button', { name: "Remove Alex Kim's picture for this game" }).tap();
	await expect(report).toHaveCount(0);
	await closePane(page);
	await expect(seat.getByTestId('avatar-face')).toHaveText('AK');
	await expect(seat.getByTestId('avatar-face')).not.toHaveAttribute('data-picture');
	await expect(alexSeat.getByTestId('avatar-face')).toHaveText('AK');

	// Alex keeps the picture on their phone; the room keeps it off their seat this game.
	await alex.reload();
	await expect(alex.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');
	await expect(seat.getByTestId('avatar-face')).toHaveText('AK');
	await alexContext.close();
	await samContext.close();
});

test(
	'a laurel with a drawn shape is reported, and the Storyteller takes it off for the game',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		// Plan M245 (Trevor, 2027-01-01): laurels of "Layers and your own shapes", with "a way to
		// report a laurel and take it off". Three devices, as the picture's test.
		test.setTimeout(60_000);
		const board = await startGame(page);
		await page.goto(`${board}/room`);
		await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
		const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
		const KITES = kitesFrame('gold');

		const alexContext = await browser.newContext({ ...testInfo.project.use });
		await alexContext.addInitScript((frame) => {
			const key = 'grim-games:player-settings:v1';
			if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ frame }));
		}, KITES);
		const alex = await alexContext.newPage();
		await alex.goto(`/join/${code}`);
		await seatSheet(alex);
		await setPlayerName(alex, 'Alex Kim');
		await alex.keyboard.press('Escape');
		await expect(page.getByTestId('status-players')).toHaveText('1 player');
		await nameSeat(page, 3, 'Alex Kim');

		// The board and every device draw it, without having the laurel's file.
		const worn = page
			.locator('[data-testid="seat"][aria-label^="Seat 3: Alex Kim"]')
			.locator(`svg[data-frame="${KITES}"]`);
		await expect(worn).toBeAttached();
		const samContext = await browser.newContext({ ...testInfo.project.use });
		const sam = await samContext.newPage();
		await sam.goto(`/join/${code}`);
		await openTab(sam, 'Grim');
		const alexSeat = sam.getByTestId('grim-seat').nth(2);
		await expect(alexSeat.locator(`svg[data-frame="${KITES}"]`)).toBeAttached();

		await alexSeat.tap();
		const sheet = sam.getByRole('dialog', { name: 'Seat 3 · Alex Kim' });
		await sheet.getByRole('button', { name: 'More for this seat' }).tap();
		await expect(sam.getByRole('menuitem', { name: 'Report picture' })).toBeDisabled();
		await sam.getByRole('menuitem', { name: 'Report laurel' }).tap();
		await sheet.getByRole('button', { name: 'More for this seat' }).tap();
		await expect(sam.getByRole('menuitem', { name: 'Laurel reported' })).toBeDisabled();
		await sam.keyboard.press('Escape');

		const report = (await playerChat(page, 'Alex Kim')).getByTestId('chat-report');
		await expect(report).toContainText('Laurel reported by 1 player');
		await expect(report.getByRole('img', { name: "Alex Kim's laurel" })).toBeVisible();
		await report.getByRole('button', { name: "Remove Alex Kim's laurel for this game" }).tap();
		await expect(report).toHaveCount(0);
		await closePane(page);
		await expect(worn).toHaveCount(0);
		await expect(alexSeat.locator('svg[data-frame]')).toHaveCount(0);

		// Alex's device still has it picked; the room keeps it off their seat this game.
		await alex.reload();
		await expect(alex.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');
		await expect(worn).toHaveCount(0);
		await alexContext.close();
		await samContext.close();
	}
);

test("Scan a code on Join game reads the Share screen's QR code into the code boxes", async ({
	page,
	browser
}, testInfo) => {
	// Plan J2 (2026-10-22): "on join room, allow an option to scan a code". In the app, since
	// an iPhone's camera app opens the link in Safari rather than the installed app.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const qr = page.getByRole('img', { name: 'QR code to join the room' });
	const png = await qr.screenshot({ animations: 'disabled' });

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await aimCamera(phone, `data:image/png;base64,${png.toString('base64')}`);
	await phone.goto('/join-game');
	await phone.getByRole('button', { name: 'Scan a code' }).tap();
	// The camera can read the code before the dialog is seen.
	await expect(
		phone.getByRole('dialog', { name: 'Scan a code' }).or(phone.getByTestId('room-preview')).first()
	).toBeVisible();
	// The code fills the boxes and shows its game, so the phone still picks Join as player or
	// ⋯ > Public Town (Trevor, 2026-10-26: one QR for both).
	await expect(phone.getByTestId('room-preview')).toContainText('First Round', {
		timeout: 15_000
	});
	await expect(phone.getByRole('dialog', { name: 'Scan a code' })).toBeHidden();
	await expect(phone.getByRole('textbox', { name: 'Room Code' })).toHaveValue(code);
	await phone.getByRole('button', { name: 'Join as player' }).tap();
	await expect(phone).toHaveURL(new RegExp(`/join/${code}$`));
	await expectInRoom(phone);
	await phoneContext.close();
});

test('Scan a code says so when the code is not a room', async ({ browser }, testInfo) => {
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	// A link that is neither a room nor a script (a script's opens it: offline-share.e2e.ts).
	await aimCamera(phone, qrSrc(renderSVG('https://example.com/menu', { border: 2 })));
	await phone.goto('/join-game');
	await phone.getByRole('button', { name: 'Scan a code' }).tap();
	const scanner = phone.getByRole('dialog', { name: 'Scan a code' });
	await expect(scanner.getByRole('alert')).toHaveText('That code isn’t for a room or a script.', {
		timeout: 15_000
	});
	await expect(phone).toHaveURL(/\/join-game$/);
	await scanner.getByRole('button', { name: 'Close' }).tap();
	await expect(scanner).toBeHidden();
	await phoneContext.close();
});

test("Share on a player's Grim tab blurs the guesses behind it", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-26, playtest): with Share open on a phone, the players around it could
	// read its guesses on the Grim behind it.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openTab(phone, 'Grim');
	await expect(phone.getByTestId('grim-seat')).toHaveCount(8);
	await phone.getByRole('button', { name: 'Share script' }).tap();
	await expect(phone.getByRole('dialog', { name: 'Share', exact: true })).toBeVisible();
	const filter = await phone
		.locator("[data-scope='dialog'][data-part='backdrop']")
		.last()
		.evaluate((el) => getComputedStyle(el).backdropFilter);
	expect(filter).toContain('blur');
	await phoneContext.close();

	// The board's Script dialog shows the same Grim tab; closing it leaves the board blurred
	// behind its own sheets.
	await page.getByRole('link', { name: 'Binder' }).tap();
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	await openTab(page, 'Grim');
	await page.keyboard.press('Escape');
	await expect(page.locator(':root')).toHaveAttribute('data-board-shown', '');
});
