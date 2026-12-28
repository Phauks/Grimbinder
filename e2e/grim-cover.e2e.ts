import { addBackgrounds } from './backgrounds.ts';
import { openNotes, openTab, frameNames } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { addNote, leaveNote, newNoteRow, noteSummaries, noteTitle } from './notes.ts';
import { nameStoryteller, toBoard, chooseScript } from './new-game.ts';
import { openSettingsDialog } from './shell.ts';
import { openPane, closePane } from './players.ts';
import { openBoardTheme } from './theme.ts';
import { overlaps } from './boxes.ts';

// Trevor's playtest notes (2026-10-26): "Hide grim guesses, eyeball feature like we use in
// notes", and "Grim cover ... Accessible from day or grim view". Later the same day: "Cover
// screen should not be hidden in ... Menu. It should show the timer, along with other non
// secret information such as the script logo", "Should allow storyteller to set if grim cover
// requires a pin to open", and "Players don't need grim cover button".

async function startGame(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	return new URL(page.url()).pathname;
}

/** Expects the cover over everything, then takes it away with its ✕. */
async function coverAndUncover(page: Page) {
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover).toBeVisible();
	// Only what isn't secret: the script, the night or day, and the timer.
	await expect(cover.getByRole('heading', { name: 'First Round' })).toBeVisible();
	await expect(cover.getByTestId('cover-storyteller')).toHaveText('Storyteller: Trev');
	await expect(cover.getByTestId('cover-phase')).toHaveText('Setup');
	await expect(cover.getByTestId('day-timer')).toBeVisible();
	await expect(cover.getByRole('button', { name: /^Seat / })).toHaveCount(0);
	// The board's background fills the screen, over the pane and the bottom bar too.
	const screen = page.viewportSize()!;
	const shade = (await cover.getByTestId('vignette').boundingBox())!;
	expect(shade.width).toBeGreaterThanOrEqual(screen.width - 1);
	expect(shade.height).toBeGreaterThanOrEqual(screen.height - 1);
	// The app's logo is at the top, clear of the lock, the ✕ and the script (Trevor, 2026-12-23).
	const logo = (await cover.getByTestId('cover-app-logo').locator('svg').boundingBox())!;
	expect(logo.height).toBeGreaterThan(40);
	for (const other of [
		cover.getByTestId('cover-lock'),
		cover.getByRole('button', { name: 'Close' }),
		cover.getByRole('heading', { name: 'First Round' })
	])
		expect(overlaps(logo, (await other.boundingBox())!)).toBe(false);
	// A stray tap on the cover keeps it.
	await cover.tap({ position: { x: 20, y: 200 } });
	await expect(cover).toBeVisible();
	await cover.getByRole('button', { name: 'Close' }).tap();
	await expect(cover).toBeHidden();
}

test('a player hides their guesses and notes on the Grim tab, and has no cover', async ({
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
	await openTab(phone, 'Grim');
	const seats = phone.getByTestId('grim-seat');
	await expect(seats).toHaveCount(8);

	// A guess and a note on seat 2.
	await seats.nth(1).tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 2 · Seat 2' });
	await sheet.getByRole('button', { name: 'Piano Player', exact: true }).tap();
	await addNote(phone, sheet.getByTestId('seat-note'), { text: 'Claims Piano Player' });
	await phone.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(seats.nth(1)).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, your guess: Piano Player, your note'
	);

	// The eye hides both, and a tap on the seat opens nothing.
	const eye = phone.getByTestId('hide-guesses');
	await expect(eye).toHaveAttribute('aria-pressed', 'false');
	const tools = await eye.boundingBox();
	await eye.tap();
	await expect(eye).toHaveAttribute('aria-pressed', 'true');
	await expect(seats.nth(1)).toHaveAttribute('aria-label', 'Seat 2: Seat 2');
	await expect(seats.nth(1).getByTestId('note-mark')).toHaveCount(0);
	await seats.nth(1).tap();
	await expect(sheet).toHaveCount(0);
	// Kept after a reload, and nothing moved.
	await phone.reload();
	await openTab(phone, 'Grim');
	await expect(eye).toHaveAttribute('aria-pressed', 'true');
	await expect(seats.nth(1)).toHaveAttribute('aria-label', 'Seat 2: Seat 2');
	expect(await eye.boundingBox()).toEqual(tools);
	// Off again, they are back.
	await eye.tap();
	await expect(seats.nth(1)).toHaveAttribute(
		'aria-label',
		'Seat 2: Seat 2, your guess: Piano Player, your note'
	);

	// The grim cover is the Storyteller's only.
	await expect(phone.getByTestId('cover-button')).toHaveCount(0);
	await phoneContext.close();
});

test('the Storyteller covers the screen from the board, beside ☰', async ({ page }) => {
	await startGame(page);
	// Who runs the game shows too (Trevor, 2026-10-27: "Include storyteller name on grim cover").
	await nameStoryteller(page, 'Trev');

	// Never in the pane.
	const menu = await openPane(page, 'Session');
	await expect(menu.getByRole('button', { name: 'Cover the screen' })).toHaveCount(0);
	await closePane(page);

	// Beside ☰ on the toolbar.
	await page.getByTestId('cover-button').tap();
	await coverAndUncover(page);
	await expect(page.getByRole('button', { name: /^Seat 1:/ })).toBeVisible();

	// The players' view, over the cover, as on /play: its title-line buttons, every tab and the
	// notes (Trevor, 2026-10-27: "As if they were within the app. We shouldn't even block
	// notes"). Back to town is here too, always (Trevor, 2026-11-02), at the front of the
	// cover's timer, the same timer as everywhere (2026-11-03), not a button of its own.
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(
		cover.getByTestId('day-timer').getByRole('button', { name: 'Back to town' })
	).toBeEnabled();
	await expect(cover.getByRole('button', { name: 'Back to town' })).toHaveCount(1);
	await cover.getByRole('button', { name: 'Player view' }).tap();
	const view = page.getByTestId('cover-player-view');
	const viewDialog = page.getByRole('dialog', { name: 'First Round' });
	await expect(viewDialog.getByRole('button', { name: 'Share script' })).toBeVisible();
	await expect.poll(() => frameNames(view)).toEqual(['Grim', 'Game', 'Players', 'More']);
	await openTab(view, 'Grim');
	await expect(view.getByTestId('grim-seat')).toHaveCount(8);
	// A player's note, kept apart from the Storyteller's and gone when the view closes.
	await openNotes(view);
	await view.getByTestId('new-note').first().tap();
	await noteTitle(newNoteRow(view)).fill('Sam is lying');
	await leaveNote(page);
	await expect.poll(noteSummaries(view)).toContain('Sam is lying');
	await viewDialog.getByRole('button', { name: 'Close' }).tap();
	await expect(view).toBeHidden();
	await cover.getByRole('button', { name: 'Player view' }).tap();
	await openNotes(view);
	await expect(view.getByTestId('new-note').first()).toBeVisible();
	await expect.poll(noteSummaries(view)).not.toContain('Sam is lying');
	await viewDialog.getByRole('button', { name: 'Close' }).tap();
	await expect(view).toBeHidden();
	await expect(cover).toBeVisible();
	await cover.getByRole('button', { name: 'Close' }).tap();
	await expect(cover).toBeHidden();
});

test('with the PIN setting on, the cover sets the PIN first and asks for it to come off', async ({
	page
}) => {
	await page.addInitScript(() => {
		if (!localStorage.getItem('grim-games:preferences:v1'))
			localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ coverPin: true }));
	});
	await startGame(page);

	// The first cover asks for the game's PIN.
	await page.getByTestId('cover-button').tap();
	const set = page.getByRole('dialog', { name: 'Set the Storyteller PIN' });
	await set.getByLabel('PIN', { exact: true }).fill('2468');
	await set.getByLabel('PIN again').fill('2468');
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover).toBeVisible();

	// ✕ asks for the PIN, over the cover; Cancel keeps it covered.
	await cover.getByRole('button', { name: 'Close' }).first().tap();
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	await expect(pin).toBeVisible();
	await pin.getByRole('button', { name: 'Cancel' }).tap();
	await expect(pin).toBeHidden();
	await expect(cover).toBeVisible();

	// A wrong PIN keeps it covered; the right one takes it off.
	await cover.getByRole('button', { name: 'Close' }).first().tap();
	await pin.getByLabel('PIN', { exact: true }).fill('1111');
	await expect(pin.getByTestId('pin-message')).toHaveText('Wrong PIN.');
	await expect(cover).toBeVisible();
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(cover).toBeHidden();
	await expect(page.getByRole('button', { name: /^Seat 1:/ })).toBeVisible();

	// The next cover takes the same PIN, with nothing to set.
	await page.getByTestId('cover-button').tap();
	await expect(cover).toBeVisible();
	await expect(set).toBeHidden();
});

// Trevor (2026-10-27): "I can't figure out how to toggle lock for grim cover", and he chose a
// lock on the cover itself plus one PIN and locks group in Settings > Storyteller.
test('the cover has its own lock, and Settings sets, changes and removes the PIN', async ({
	page
}) => {
	await startGame(page);
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	const lock = cover.getByTestId('cover-lock');
	await expect(lock).toHaveAttribute('aria-pressed', 'false');

	// On: the game has no PIN yet, so it sets one first.
	await lock.tap();
	const set = page.getByRole('dialog', { name: 'Set the Storyteller PIN' });
	await set.getByLabel('PIN', { exact: true }).fill('2468');
	await set.getByLabel('PIN again').fill('2468');
	await expect(lock).toHaveAttribute('aria-pressed', 'true');

	// Off takes the PIN, so a player can't switch it off.
	await lock.tap();
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	await pin.getByRole('button', { name: 'Cancel' }).tap();
	await expect(lock).toHaveAttribute('aria-pressed', 'true');
	await lock.tap();
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(lock).toHaveAttribute('aria-pressed', 'false');
	// Back on is one tap: the game keeps its PIN.
	await lock.tap();
	await expect(lock).toHaveAttribute('aria-pressed', 'true');
	await cover.getByRole('button', { name: 'Close' }).first().tap();
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(cover).toBeHidden();

	// Settings > Storyteller > PIN and locks: the same switch, and the game's PIN.
	await openSettingsDialog(page);
	const settings = page.getByRole('dialog', { name: 'Settings' });
	const back = settings.getByRole('button', { name: 'All settings' });
	if (await back.isVisible()) await back.tap();
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Hosting' })
		.tap();
	await expect(settings.getByRole('heading', { name: 'PIN and locks' })).toBeVisible();
	await expect(
		settings.getByRole('checkbox', { name: 'PIN to uncover the binder', includeHidden: true })
	).toBeChecked();
	await expect(settings.getByText('Set for this game.')).toBeVisible();

	// Change: the old PIN, then a new one.
	await settings.getByRole('button', { name: 'Change PIN' }).tap();
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await set.getByLabel('PIN', { exact: true }).fill('1357');
	await set.getByLabel('PIN again').fill('1357');
	await expect(set).toBeHidden();

	// Remove takes the new PIN.
	await settings.getByRole('button', { name: 'Remove PIN' }).tap();
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(pin.getByTestId('pin-message')).toHaveText('Wrong PIN.');
	await pin.getByLabel('PIN', { exact: true }).fill('1357');
	await expect(settings.getByText('None for this game.')).toBeVisible();
	await expect(settings.getByRole('button', { name: 'Set PIN' })).toBeVisible();
	await expect(settings.getByRole('button', { name: 'Remove PIN' })).toBeDisabled();
});

test('the cover shows the game background, dimmed, and holds it still with animations off', async ({
	page
}) => {
	test.slow();
	// Trevor, 2026-11-16: "when using grim cover, it should still show the background of the
	// game"; his pick, C: the cover as it was over the background, dimmed.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await addBackgrounds(page);
	await startGame(page);
	const theme = await openBoardTheme(page, 'Background');
	await theme.getByRole('button', { name: 'Night snow' }).tap();
	await closePane(page);

	await page.getByTestId('cover-button').first().tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover).toBeVisible();
	const background = cover.getByTestId('board-background');
	await expect(background).toHaveAttribute('data-layers', '2');
	await expect(cover.getByTestId('cover-dim')).toBeAttached();
	// The script's logo and name stay, over the background.
	await expect(cover.getByRole('heading', { name: 'First Round' })).toBeVisible();
	// The device's Reduce motion turns animations off (Match device): held still.
	await expect(background).toHaveAttribute('data-still', '');
	await cover.getByRole('button', { name: 'Close' }).tap();
	await expect(cover).toBeHidden();

	// With animations on, the cover's copy moves, though the board's own under it holds still.
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.getByTestId('cover-button').first().tap();
	await expect(cover).toBeVisible();
	await expect(background).not.toHaveAttribute('data-still', '');
	await expect(
		page.locator("[data-testid='board-background']:not(dialog [data-testid='board-background'])")
	).toHaveAttribute('data-still', '');
});
