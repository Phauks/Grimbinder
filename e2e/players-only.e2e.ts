import { PLAY_FIRST_ROUND } from './main-game.ts';
import { openGameTab } from './new-game.ts';
import { openNotes, openTab, expectOnGrim, playerFrame } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickNumber } from './number-select.ts';
import { leaveNote, newNoteRow, noteSummaries, noteTitle } from './notes.ts';

/** The titles of the notes this phone keeps for First Round (notebook-store). */
const storedNotes = (page: Page) => () =>
	page.evaluate(
		() =>
			new Promise<string[]>((resolve, reject) => {
				const open = indexedDB.open('grim-games-player', 1);
				open.onsuccess = () => {
					const get = open.result.transaction('notebooks').objectStore('notebooks').getAll();
					get.onsuccess = () => {
						open.result.close();
						const books = get.result as { notes?: { title: string }[] }[];
						resolve(books.flatMap((book) => book.notes ?? []).map((n) => n.title));
					};
					get.onerror = () => reject(get.error);
				};
				open.onerror = () => reject(open.error);
			})
	);

// A players-only game (plan M55, Trevor 2026-11-05): no Storyteller in the app, so the
// player keeps their own town on /play's Grim tab, on this phone only.

test('a player sets up and marks their own town with no room', async ({ page }) => {
	await page.goto(PLAY_FIRST_ROUND);
	await openTab(page, 'Grim');
	const grim = page.getByRole('tabpanel');

	// Seven seats to start, never None (Trevor, 2026-11-06: "Seats should start at 7").
	const seats = page.getByTestId('grim-seat');
	await expect(seats).toHaveCount(7);
	await expect(grim.getByRole('combobox', { name: 'Seats', exact: true })).toHaveText(/7/);

	// A seat's sheet: name it, mark it dead, then its ghost vote spent.
	await seats.nth(2).tap();
	const sheet = page.getByRole('dialog', { name: /Seat 3/ });
	await sheet.getByRole('textbox', { name: 'Name' }).fill('Jo Ann');
	await expect(sheet.getByRole('heading', { name: 'Seat 3 · Jo Ann' })).toBeVisible();
	const vote = sheet.getByRole('checkbox', { name: 'Ghost vote used' });
	await expect(vote).toBeDisabled();
	await sheet.getByText('Dead', { exact: true }).tap();
	await expect(vote).toBeEnabled();
	await sheet.getByText('Ghost vote used', { exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(seats.nth(2)).toHaveAttribute('aria-label', /Jo Ann, dead, ghost vote used/);

	// Notes lists the town's seats for notes on players, as in a room (Trevor, 2026-11-06).
	await openNotes(page);
	await page.getByRole('combobox', { name: 'Show notes on' }).tap();
	const owners = page.getByRole('option');
	await expect(owners).toHaveCount(8);
	await expect(owners.nth(3)).toHaveText('Jo Ann');
	await page.keyboard.press('Escape');
	await openTab(page, 'Grim');

	// Kept on the phone: a reload brings the same town back.
	await page.reload();
	await openTab(page, 'Grim');
	await expect(seats).toHaveCount(7);
	await expect(seats.nth(2)).toHaveAttribute('aria-label', /Jo Ann, dead, ghost vote used/);

	// Fewer seats drop the last ones.
	await pickNumber(page.getByTestId('grim-tools'), 'Seats', '5 seats');
	await expect(seats).toHaveCount(5);
});

test('New game starts a players-only game, and Join game lists it apart', async ({ page }) => {
	// Trevor, 2026-11-06: "There is no difference between setup for a storyteller or player on
	// the first screen. It just changes the options later", and players-only games "show up
	// differently in the resume game area" (2026-11-05).
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	const host = page.getByRole('combobox', { name: 'Host' });
	await expect(host).toHaveText(/Storyteller/);
	// A line under Host says when to use each (Trevor, 2026-11-06), and nothing moves with it.
	const hint = page.getByTestId('host-hint');
	await expect(hint).toHaveText(/You run the game here/);
	const keep = page.getByText('Keep seats', { exact: true });
	// The app's own font, once in, wraps the hint differently.
	await page.waitForFunction(
		() =>
			document.fonts.status === 'loaded' &&
			[...document.fonts].some((face) => face.status === 'loaded')
	);
	const keepTop = (await keep.boundingBox())!.y;
	await host.tap();
	await page.getByRole('option', { name: /^Local\b/ }).tap();
	await expect(hint).toHaveText(/The Storyteller isn’t using the app/);
	// Within a pixel: the line box rounds differently with other words in it.
	expect((await keep.boundingBox())!.y).toBeCloseTo(keepTop, 0);
	// The same screen: Room vote, the script preview, and Modes and rules all stay.
	await expect(page.getByRole('link', { name: 'Room vote' })).toBeVisible();
	await openGameTab(page, 'Script');
	await expect(page.getByTestId('script-preview')).toBeVisible();
	await openGameTab(page, 'Modes and rules');
	await expect(page.getByTestId('modes-and-rules')).toBeVisible();
	await page.getByRole('button', { name: 'Create game' }).tap();

	// Straight to the player screen's Grim tab, where the town is set up.
	await expect(page).toHaveURL(/\/play$/);
	await expectOnGrim(page);
	await pickNumber(page.getByTestId('grim-tools'), 'Seats', '6 seats');
	await page.getByTestId('grim-seat').nth(0).tap();
	const sheet = page.getByRole('dialog', { name: /Seat 1/ });
	await sheet.getByText('Dead', { exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// Join game: its own section, between the rooms and the Storyteller's games.
	await page.goto('/join-game');
	await expect(page.getByRole('heading', { level: 2 })).toHaveText([
		'Coming up',
		'As player',
		'Players only',
		'As Storyteller'
	]);
	const row = page.getByTestId('players-only-games').getByRole('button');
	await expect(row).toHaveCount(1);
	await expect(row).toContainText('First Round');
	await expect(row).toContainText('6 seats · 1 dead');

	// A tap goes back to its town, on Grim.
	await row.tap();
	await expect(page).toHaveURL(/\/play$/);
	await expectOnGrim(page);
	await expect(page.getByTestId('grim-seat')).toHaveCount(6);

	// A note written in this game, kept on the phone.
	const notes = await openNotes(page);
	await notes.getByTestId('new-note').first().tap();
	await noteTitle(newNoteRow(notes)).fill('Bob claims Card Counter');
	await leaveNote(page);
	await expect.poll(noteSummaries(notes)).toContain('Bob claims Card Counter');
	await expect.poll(storedNotes(page)).toContain('Bob claims Card Counter');

	// A new game on the same script starts on a clear board (Trevor, 2026-11-10: the old
	// town stayed "not even making a new game").
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	await page.getByRole('combobox', { name: 'Host' }).tap();
	await page.getByRole('option', { name: /^Local\b/ }).tap();
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/play$/);
	const fresh = page.getByTestId('grim-seat');
	await expect(fresh).toHaveCount(7);
	await expect(fresh.nth(0)).not.toHaveAttribute('aria-label', /dead/);
	// Notes go too: they are "usually associated with actions in a game" (Trevor, 2026-11-10).
	await openNotes(page);
	await expect(notes.getByTestId('new-note').first()).toBeVisible();
	await expect.poll(noteSummaries(notes)).not.toContain('Bob claims Card Counter');
	expect(await storedNotes(page)()).not.toContain('Bob claims Card Counter');
	await page.goto('/join-game');
	await expect(page.getByTestId('players-only-games').getByRole('button')).toContainText('7 seats');
});

test('New game in More clears a Local board and its notes', async ({ page }) => {
	// Trevor, 2026-11-10: not on the Grim tab, "because it affects notes and grim"; in the game
	// screen, More > Session (one game screen, Dec 17 2026).
	await page.goto(PLAY_FIRST_ROUND);
	// Only a script being read: no game yet, so no New game.
	await expect(page.getByTestId('local-new-game')).toHaveCount(0);
	await openTab(page, 'Grim');
	await page.getByTestId('grim-seat').nth(1).tap();
	const sheet = page.getByRole('dialog', { name: /Seat 2/ });
	await sheet.getByRole('textbox', { name: 'Name' }).fill('Sam');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	let notes = await openNotes(page);
	await notes.getByTestId('new-note').first().tap();
	await noteTitle(newNoteRow(notes)).fill('Sam claims Card Counter');
	await leaveNote(page);
	await expect.poll(storedNotes(page)).toContain('Sam claims Card Counter');

	// More's New game asks first, then opens the new game's town: everyone kept in their
	// seat while Keep seats is on (Trevor, 2026-12-13: "retain user seats in case ppl don't
	// move"), the notes gone. The town turns into the game screen once the player turns from
	// its Grim tab, where a tablet shows Notes beside it.
	await openTab(page, 'Script');
	await expect(playerFrame(page).first()).toBeVisible();
	await openTab(page, 'Session');
	await page.getByTestId('local-new-game').tap();
	const ask = page.getByRole('alertdialog', { name: 'Start a new game?' });
	const keep = ask.getByRole('checkbox', { name: 'Keep seats' });
	await expect(keep).toBeChecked();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expectOnGrim(page);
	const seats = page.getByTestId('grim-seat');
	await expect(seats).toHaveCount(7);
	await expect(seats.nth(1)).toHaveAttribute('aria-label', /Sam/);
	notes = await openNotes(page);
	await expect(notes.getByTestId('new-note').first()).toBeVisible();
	await expect.poll(noteSummaries(notes)).not.toContain('Sam claims Card Counter');
	expect(await storedNotes(page)()).not.toContain('Sam claims Card Counter');

	// Keep seats off: an empty town.
	await openTab(page, 'Session');
	await page.getByTestId('local-new-game').tap();
	await ask.getByText('Keep seats', { exact: true }).tap();
	await expect(keep).not.toBeChecked();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await openTab(page, 'Grim');
	await expect(seats).toHaveCount(7);
	await expect(seats.nth(1)).not.toHaveAttribute('aria-label', /Sam/);
	// With no name to keep, Keep seats is off and can't be turned on.
	await openTab(page, 'Session');
	await page.getByTestId('local-new-game').tap();
	await expect(keep).not.toBeChecked();
	await expect(keep).toBeDisabled();
	await ask.getByRole('button', { name: 'Cancel' }).tap();
});

test('a Local seat takes a Stranger from the character list, and gives it back', async ({
	page
}) => {
	// Trevor, 2026-11-10: a Stranger "should show up as a character type, not above", and
	// must come off again once set.
	await page.goto(PLAY_FIRST_ROUND);
	await openTab(page, 'Grim');
	// No Storyteller's board to fit (Trevor, 2026-11-10): the shape button isn't there at all.
	await expect(page.getByTestId('grim-tools')).toBeVisible();
	await expect(page.getByTestId('match-shape')).toHaveCount(0);

	const seat = page.getByTestId('grim-seat').nth(3);
	await seat.tap();
	const sheet = page.getByRole('dialog', { name: /Seat 4/ });
	// No separate Stranger drop-down over the seat's rows.
	await expect(sheet.getByRole('combobox', { name: 'Stranger' })).toHaveCount(0);
	const townsfolk = sheet.locator('[data-guess-key="type:townsfolk"]');
	await expect(townsfolk).toBeVisible();

	// The script's Strangers, and any other one, sit in the list as their own type.
	await expect(sheet.getByRole('button', { name: 'Coffee Wagon', exact: true })).toBeAttached();
	const scapegoat = sheet.getByRole('button', { name: 'Fall Guy', exact: true });
	await scapegoat.scrollIntoViewIfNeeded();
	await scapegoat.tap();
	await expect(sheet.getByTestId('seat-guesses')).toContainText('Fall Guy');
	await expect(seat).toHaveAttribute('aria-label', /Stranger: Fall Guy/);
	// A Stranger's seat takes only Good or Evil.
	await expect(townsfolk).toHaveCount(0);

	// A second tap takes the Stranger off again; it also leads the seat's Guesses now
	// (Trevor, 2026-11-16).
	await expect(scapegoat).toHaveCount(2);
	await scapegoat.last().tap();
	await expect(seat).not.toHaveAttribute('aria-label', /Stranger/);
	await expect(townsfolk).toBeVisible();
});

// Trevor, 2026-11-15: "In a local only grim, should be able to arrange tokens as desired":
// the board's own seat arranging (hold a seat, then drag it anywhere, or onto another seat to
// swap the two players).
test('a players-only town arranges its seats as the board does', async ({ page }) => {
	await page.goto(PLAY_FIRST_ROUND);
	await openTab(page, 'Grim');
	const seats = page.getByTestId('grim-seat');
	await expect(seats).toHaveCount(7);
	const centre = async (i: number) => {
		const box = (await seats.nth(i).boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	/** Holds seat `i` still until it is picked up, then drags it to `to` and lets go. */
	const holdAndDrag = async (i: number, to: { x: number; y: number }) => {
		const from = await centre(i);
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await expect(seats.nth(i)).toHaveClass(/dragging/);
		await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
		await page.mouse.move(to.x, to.y, { steps: 4 });
		await page.mouse.up();
	};

	// Seat 1 goes inside the ring, clear of the others; the rest stay put, and the hold is
	// not also a tap that opens the seat.
	const town = (await page.getByTestId('player-grim').boundingBox())!;
	const seat2 = await centre(1);
	const to = { x: town.x + town.width / 2, y: town.y + town.height * 0.3 };
	await holdAndDrag(0, to);
	const moved = await centre(0);
	expect(Math.abs(moved.x - to.x)).toBeLessThan(4);
	expect(Math.abs(moved.y - to.y)).toBeLessThan(4);
	expect(await centre(1)).toEqual(seat2);
	await expect(page.getByRole('dialog')).toBeHidden();
	/** How far down seat 1 sits, against seat 4 on the ring, both from the town's top. */
	const depth = async (box: { y: number }) =>
		((await centre(0)).y - box.y) / ((await centre(3)).y - box.y);
	const placed = await depth(town);

	// A tap still opens the seat: name seat 2.
	await seats.nth(1).tap();
	const sheet = page.getByRole('dialog', { name: /Seat 2/ });
	await sheet.getByRole('textbox', { name: 'Name' }).fill('Ana');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// Seat 2 dropped on seat 3: the two players swap, Ana now in seat 3.
	await holdAndDrag(1, await centre(2));
	await expect(seats.nth(2)).toHaveAttribute('aria-label', /Ana/);
	await expect(seats.nth(1)).not.toHaveAttribute('aria-label', /Ana/);

	// Kept on the phone: a reload draws seat 1 where it was put, now in the game screen, whose
	// grim keeps to its room (shorter beside the pane), so at the same place in the ring.
	await page.reload();
	await openTab(page, 'Grim');
	const again = (await page.getByTestId('player-grim').boundingBox())!;
	const after = await centre(0);
	expect(Math.abs(after.x - (again.x + again.width / 2))).toBeLessThan(4);
	expect(Math.abs((await depth(again)) - placed)).toBeLessThan(0.02);
	await expect(seats.nth(2)).toHaveAttribute('aria-label', /Ana/);
});

// Trevor, 2026-11-16: "In grim view for local, parity is having issues. Traveler does not
// appear in guesses area." A marked Stranger leads the seat's Guesses, the dead badge spends
// the ghost vote as on the board, and the Script tab lists the town's Strangers as a room's.
test("a players-only town's Strangers and ghost votes work as the board's", async ({ page }) => {
	await page.goto(PLAY_FIRST_ROUND);
	await openTab(page, 'Grim');
	const seats = page.getByTestId('grim-seat');
	await seats.nth(0).tap();
	const sheet = page.getByRole('dialog', { name: /Seat 1/ });
	await sheet.getByRole('searchbox').first().fill('Coffee Wagon');
	await sheet.getByText('Coffee Wagon', { exact: true }).first().tap();
	const guesses = sheet.getByTestId('seat-guesses');
	await expect(guesses.getByRole('button', { name: /Coffee Wagon/ })).toBeVisible();
	await sheet.getByText('Dead', { exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// The dead badge is the ghost vote's switch.
	await seats.nth(0).getByTestId('dead-mark').tap();
	await expect(seats.nth(0)).toHaveAttribute('aria-label', /ghost vote used/);
	await expect(page.getByRole('dialog')).toBeHidden();
	await seats.nth(0).getByTestId('dead-mark').tap();
	await expect(seats.nth(0)).toHaveAttribute('aria-label', /ghost vote not used/);

	// The Script tab lists the Stranger in play, not the recommended ones.
	await openTab(page, 'Script');
	await expect(page.locator('[data-character="coffeewagon"]')).toBeVisible();
	await expect(page.locator('[data-character="fallguy"]')).toHaveCount(0);

	// A tap on the Stranger in Guesses takes it off the seat.
	await openTab(page, 'Grim');
	await seats.nth(0).tap();
	await guesses.getByRole('button', { name: /Coffee Wagon/ }).tap();
	await expect(guesses.getByRole('button', { name: /Coffee Wagon/ })).toHaveCount(0);
	await expect(seats.nth(0)).not.toHaveAttribute('aria-label', /Stranger/);
});

// Trevor, 2026-11-16: an "Off-script characters" toggle on a Local seat's sheet lets a
// guess be any official character, and the game remembers it.
test('a Local seat guesses an off-script character once the toggle is on', async ({ page }) => {
	await page.goto(PLAY_FIRST_ROUND);
	await openTab(page, 'Grim');
	const seats = page.getByTestId('grim-seat');
	await seats.nth(1).tap();
	const sheet = page.getByRole('dialog', { name: /Seat 2/ });
	const offScript = sheet.getByRole('checkbox', { name: 'Off-script characters' });
	await expect(offScript).not.toBeChecked();
	// Rattlesnake is not on First Round, so the list leaves it out until the toggle is on.
	await expect(sheet.getByRole('button', { name: 'Rattlesnake', exact: true })).toHaveCount(0);
	await sheet.getByText('Off-script characters', { exact: true }).tap();
	await expect(offScript).toBeChecked();
	await sheet.getByRole('searchbox').first().fill('Rattlesnake');
	await sheet.getByRole('button', { name: 'Rattlesnake', exact: true }).tap();
	await expect(
		sheet.getByTestId('seat-guesses').getByRole('button', { name: /Rattlesnake/ })
	).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// Remembered for the game: another seat's sheet, after a reload, still shows it on.
	await page.reload();
	await openTab(page, 'Grim');
	await seats.nth(2).tap();
	const next = page.getByRole('dialog', { name: /Seat 3/ });
	await expect(next.getByRole('checkbox', { name: 'Off-script characters' })).toBeChecked();
	await expect(next.getByRole('button', { name: 'Rattlesnake', exact: true })).toBeAttached();
});
