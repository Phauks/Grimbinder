import { expect, test, type Page } from '@playwright/test';
import { openProfile, setPlayerName, expectSettingsNamed } from './player-name.ts';
import { pickScript, toBoard } from './new-game.ts';
import { dealToEveryone, notEveryone } from './deal.ts';
import { buildBag, setPlayers } from './bag-steps.ts';

// Deal (Trevor, 2026-10-26: "auto select characters and send to players"): the bag goes to the
// seats at random, every seat whether or not its player has a phone, and a seated phone holds
// to see its own character while the Storyteller lets players see theirs.

const choice = (page: Page, name: string) =>
	page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]'));

/**
 * A player with no phone opens the tile with their name and says they are that player before
 * it shows (Trevor, 2026-11-06: "we should have some confirmation that they are that player").
 */
async function openAs(page: Page, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Tile ${name}, held by`) }).tap();
	// The name is a badge in the heading, so a space can come before the "?".
	const who = page.getByRole('alertdialog', { name: new RegExp(`^Are you ${name} ?\\?$`) });
	await who.getByRole('button', { name: 'Confirm' }).tap();
	await expect(who).toBeHidden();
}

/** The name tiles for players with no phone, in the order they stand on the draw. */
const namedTiles = (page: Page) => page.getByRole('button', { name: /^Tile .+, held by/ });

/** Names seat `number` on the board: a phone with that name sits there (Trevor, 2026-10-26). */
async function nameSeat(page: Page, board: string, number: number, name: string) {
	await page.goto(board);
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

test('Deal gives every seat a character, and a seated phone holds to see its own', async ({
	page,
	browser
}, testInfo) => {
	// Two devices, a deal, the draw and the minute's timer: more than the default 30 seconds
	// when the machine is busy (it ran out on the later taps, 2026-11-02).
	test.slow();
	// The Storyteller's clock, so the minute players may look can be skipped.
	await page.clock.install();
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await setPlayers(page, 5);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	for (const name of ['Washerwoman', 'Empath', 'Monk', 'Poisoner', 'Imp'])
		await choice(page, name).tap();
	await buildBag(page);
	await expect(page).toHaveURL(`${board}/draw`);

	// A phone joins, and the Storyteller seats it in seat 2.
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');
	await nameSeat(page, board, 2, 'Alex');
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '2');
	await expectSettingsNamed(phone, 'Alex');
	// Nothing to see before the deal: the status line shows the game, not Your character
	// (Trevor, 2026-11-03: no button of its own).
	await expect(phone.getByTestId('your-character')).toHaveCount(0);
	await expect(phone.getByTestId('players-status')).toBeVisible();
	const statusRow = phone.getByTestId('player-status-row');
	const rowBefore = await statusRow.boundingBox();

	// Deal to everyone opens the board with the deal to check (Trevor, 2026-12-22): nobody sees
	// theirs, and two players tapped swap.
	await page.goto(`${board}/draw`);
	await page.getByRole('button', { name: 'Deal to everyone' }).tap();
	const check = page.getByTestId('deal-check');
	await expect(check).toBeVisible();
	await expect(phone.getByTestId('your-character')).toHaveCount(0);
	const seat = (n: number) => page.getByRole('button', { name: new RegExp(`^Seat ${n}:`) });
	const CHARACTER = /Washerwoman|Empath|Monk|Poisoner|Imp/;
	const has = async (n: number) =>
		CHARACTER.exec((await seat(n).getAttribute('aria-label')) ?? '')?.[0];
	const [one, two] = [await has(1), await has(2)];
	const swap = check.getByRole('button', { name: 'Swap' });
	await expect(swap).toBeDisabled();
	await seat(1).tap();
	await seat(2).tap();
	await swap.tap();
	await expect.poll(() => has(1)).toBe(two);
	expect(await has(2)).toBe(one);
	await expect(swap).toBeDisabled();
	await check.getByRole('button', { name: 'Deal again' }).tap();
	await expect(phone.getByTestId('your-character')).toHaveCount(0);
	const dealt = await has(2);
	// Its X would leave with nobody shown theirs, so it asks first (Trevor, 2026-12-24).
	const leave = page.getByRole('alertdialog', { name: 'Close without showing characters?' });
	await check.getByRole('button', { name: 'Close' }).tap();
	await leave.getByRole('button', { name: 'Cancel' }).tap();
	await expect(leave).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(leave).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(leave).toBeHidden();
	await expect(check).toBeVisible();
	// It says who has no phone before it leaves the board for the draw (Trevor, 2026-12-23: "it
	// goes back to the draw screen. Not sure why"). Cancel or Escape goes on checking the deal.
	const showAll = page.getByRole('button', { name: 'Show characters', exact: true });
	const ask = notEveryone(page);
	await showAll.tap();
	await expect(ask.getByTestId('roles-gap')).toHaveCount(4);
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(ask).toBeHidden();
	await expect(check).toBeVisible();
	await showAll.tap();
	await expect(ask).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(ask).toBeHidden();
	await expect(check).toBeVisible();
	await expect(phone.getByTestId('your-character')).toHaveCount(0);
	await showAll.tap();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(check).toBeHidden();
	// Deal shows them as Show characters does (Trevor, 2026-11-06: "it does not open the board
	// to showcase the tokens to non-phone players"): the draw holds a tile with each name of a
	// player with no phone, by name, and Alex's phone sees theirs on the phone.
	await expect(page).toHaveURL(`${board}/draw`);
	await expect(page.getByRole('heading', { name: 'No device', exact: true })).toBeVisible();
	const named = namedTiles(page);
	await expect(named).toHaveCount(4);
	const dealtNames = await named.evaluateAll((tiles) => tiles.map((t) => t.ariaLabel));
	expect(dealtNames).toEqual([
		'Tile Seat 1, held by Seat 1',
		'Tile Seat 3, held by Seat 3',
		'Tile Seat 4, held by Seat 4',
		'Tile Seat 5, held by Seat 5'
	]);
	await expect(page.getByRole('button', { name: /^Tile \S+, drawn$/ })).toHaveCount(1);

	// Your character covers the game's status in the same box, so nothing moves (the board
	// open, as before the deal, so the status says where the game is up to).
	await page.goto(board);
	await expect(phone.getByTestId('your-character')).toBeVisible();
	// It counts down the minute the phone may look (Trevor, 2026-11-12).
	await expect(phone.getByTestId('your-character')).toHaveText(/^Your character · [01]:[0-5]\d$/);
	await expect(async () => expect(await statusRow.boundingBox()).toEqual(rowBefore)).toPass();
	// The phone holds to see its character; the name shows only while held.
	await phone.getByTestId('your-character').tap();
	const card = phone.getByRole('dialog', { name: 'Your character' });
	const hold = card.getByTestId('role-hold');
	await expect(card.getByTestId('role-name')).toBeHidden();
	// Seeing it moves nothing in the card (Trevor, 2026-10-28: "there is reflow").
	const before = await card.boundingBox();
	// The fair-play notice shows before and while it is held (Trevor, 2026-10-27).
	const fairPlay = card.getByTestId('fair-play');
	await expect(fairPlay).toContainText('This is for your eyes only');
	await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	await expect(card.getByTestId('role-name')).toBeVisible();
	await expect(card.getByTestId('role-name')).toHaveText(/Washerwoman|Empath|Monk|Poisoner|Imp/);
	const phoneSees = (await card.getByTestId('role-name').textContent())!.trim();
	// What the check ended with, not the tile first dealt.
	expect(phoneSees).toBe(dealt);
	await expect(fairPlay).toBeVisible();
	expect(await card.boundingBox()).toEqual(before);
	await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	await expect(card.getByTestId('role-name')).toBeHidden();

	// The Storyteller's player view has the same row (Trevor, 2026-10-30): pick a seat, then
	// see that seat's card as its phone does.
	await page.goto(board);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const view = page.getByTestId('script-scroll');
	await expect(view.getByTestId('your-character')).toHaveText(/^Your character · [01]:[0-5]\d$/);
	await view.getByTestId('your-character').tap();
	await page.getByTestId('role-seats').getByRole('button', { name: /Alex/ }).tap();
	const stCard = page.getByRole('dialog').filter({ has: page.getByTestId('role-card') });
	const stHold = stCard.getByTestId('role-hold');
	await stHold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	await expect(stCard.getByTestId('role-name')).toHaveText(phoneSees);
	await stHold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	await page.keyboard.press('Escape');
	await expect(stCard).toBeHidden();

	// Players lists every seat; who has seen theirs is no longer marked (Trevor, 2026-11-01:
	// "remove 'has seen theirs'"). Seat 2 has a phone, the others none.
	await page.goto(`${board}/players`);
	const rows = page.getByTestId('room-player');
	await expect(rows).toHaveCount(5);
	await expect(page.getByTestId('room-player-seen')).toHaveCount(0);
	await expect(rows.nth(1).getByTestId('room-player-phone')).toHaveAttribute('data-phone', 'here');
	await expect(rows.nth(0).getByTestId('room-player-phone')).toHaveAttribute('data-phone', 'none');

	// A minute after it was turned on, it turns itself off and the phone can no longer open it
	// (Trevor, 2026-10-28: "only be available for 1 minute, then turn off"). A button, not a
	// switch (Trevor, 2026-10-30), beside the ✕, that turns into the timer while players can
	// look (Trevor, 2026-10-31), as the standard button reading "Show" (Trevor, 2026-11-15).
	const toggle = page.getByTestId('roles-show');
	await expect(toggle).toHaveAttribute('data-shown', 'true');
	await expect(toggle).toHaveAccessibleName(/^Hide characters, 0:[0-5]\d left$/);
	// The Storyteller sees how much longer (Trevor, 2026-10-29).
	const timeLeft = page.getByTestId('roles-time-left');
	await expect(timeLeft).toHaveText(/^0:[0-5]\d$/);
	await page.clock.fastForward('01:01');
	await expect(toggle).toHaveAccessibleName('Show characters');
	await expect(timeLeft).toBeHidden();
	await expect(card).toBeHidden();
	await expect(phone.getByTestId('your-character')).toHaveCount(0);

	// Shown again, and hidden by hand. Every seat has a character but only seat 2 has a phone,
	// so it first says who won't see theirs (Trevor, 2026-10-31); Cancel shows nothing.
	await toggle.tap();
	const warning = notEveryone(page);
	const gaps = warning.getByTestId('roles-gap');
	await expect(gaps).toHaveCount(4);
	await expect(gaps.first()).toContainText('Seat 1');
	await expect(gaps.first()).toContainText('No device');
	await expect(warning).not.toContainText('Alex');
	await warning.getByRole('button', { name: 'Cancel' }).tap();
	await expect(toggle).toHaveAccessibleName('Show characters');
	await toggle.tap();
	await warning.getByRole('button', { name: 'Confirm' }).tap();
	await expect(phone.getByTestId('your-character')).toBeVisible();
	// Then the draw, where each player with no phone has their tile held again with their name
	// on it, for the usual reveal and Confirm on this device, in any order (Trevor, 2026-11-01:
	// "it should use the normal draw area").
	await expect(page).toHaveURL(`${board}/draw`);
	await expect(named).toHaveCount(4);
	// The same tiles in the same order as after Deal: one way to show them, so the two can't
	// drift apart (Trevor, 2026-11-06).
	expect(await named.evaluateAll((tiles) => tiles.map((t) => t.ariaLabel))).toEqual(dealtNames);
	// Cancel on "Are you ...?" shows nothing.
	await named.nth(2).tap();
	const who = page.getByRole('alertdialog', { name: /^Are you Seat 4 ?\?$/ });
	await who.getByRole('button', { name: 'Cancel' }).tap();
	await expect(who).toBeHidden();
	await expect(page.getByTestId('reveal')).toBeHidden();
	await openAs(page, 'Seat 4');
	const reveal = page.getByTestId('reveal');
	await expect(reveal.getByTestId('reveal-name')).toHaveText(
		/Washerwoman|Empath|Monk|Poisoner|Imp/
	);
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(reveal).toBeHidden();
	await expect(named).toHaveCount(3);
	await expect(page.getByRole('button', { name: /^Tile \S+, drawn$/ })).toHaveCount(2);
	// Seen, Seat 4's tile stays where it stood, so nothing moves.
	const bag = page.getByRole('list', { name: 'Bag' }).getByRole('button');
	await expect(bag.nth(2)).toHaveAccessibleName(/^Tile \d, drawn$/);
	await expect(bag.nth(3)).toHaveAccessibleName('Tile Seat 5, held by Seat 5');
	await page.goto(`${board}/players`);
	// The page is ready (players can still look) before the tap that hides them.
	await expect(toggle).toHaveAccessibleName(/^Hide characters/);
	await toggle.tap();
	await expect(toggle).toHaveAccessibleName('Show characters');
	await expect(phone.getByTestId('your-character')).toHaveCount(0);
	// Off for the Storyteller's player view too.
	await page.goto(board);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	await expect(view.getByTestId('players-status')).toBeVisible();
	await expect(view.getByTestId('your-character')).toHaveCount(0);
	await phoneContext.close();
});

// The Gardener (M16, Trevor 2026-11-02: "just let them set what character they are, but not
// location for now"): no bag, the Storyteller sets each character on the board, and after Show
// characters each player with no phone gets a tile with their name for the usual reveal.
// Wiki: https://wiki.bloodontheclocktower.com/Gardener
test('characters set on the board give players with no phone a name tile to see theirs', async ({
	page
}) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await setPlayers(page, 5);
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	for (const [number, character] of [
		[1, 'Empath'],
		[2, 'Imp']
	] as const) {
		await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
		await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name: character, exact: true })
			.tap();
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
	}

	// Named out of order: the tiles stand by name, not seat (Trevor, 2026-11-06: "it should sort
	// names alphabetically, not random").
	await nameSeat(page, board, 1, 'Zoe');
	await nameSeat(page, board, 2, 'Ben');

	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	await page.goto(`${board}/players`);
	await page.getByTestId('roles-show').tap();
	await notEveryone(page).getByRole('button', { name: 'Confirm' }).tap();

	// No bag, yet the draw has a tile for each, held, with the player's name on it.
	await expect(page).toHaveURL(`${board}/draw`);
	await expect(page.getByTestId('no-bag')).toBeHidden();
	const named = namedTiles(page);
	await expect(named).toHaveCount(2);
	await expect(named.nth(0)).toHaveAccessibleName(/^Tile Ben, held by/);
	await expect(named.nth(1)).toHaveAccessibleName(/^Tile Zoe, held by/);
	await openAs(page, 'Zoe');
	const reveal = page.getByTestId('reveal');
	await expect(reveal.getByTestId('reveal-name')).toHaveText(/^\s*Empath\b/);
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(reveal).toBeHidden();
	await expect(named).toHaveCount(1);
	await openAs(page, 'Ben');
	await expect(reveal.getByTestId('reveal-name')).toHaveText(/^\s*Imp\b/);
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(named).toHaveCount(0);
	await expect(page.getByTestId('no-bag')).toBeVisible();
});

// Playtest (Trevor, 2026-10-26: "I joined a game as Phone ... I did not get notified, and my
// name was not placed in the grim"): Deal gives a phone that sits nowhere the first unnamed
// seat, so it gets its character without the Storyteller typing its name.
test('a phone that joins is named on a seat and gets its character from Deal', async ({
	page,
	browser
}, testInfo) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await setPlayers(page, 5);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	for (const name of ['Washerwoman', 'Empath', 'Monk', 'Poisoner', 'Imp'])
		await choice(page, name).tap();
	await buildBag(page);
	await expect(page).toHaveURL(`${board}/draw`);

	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(`${board}/draw`);
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Phone');
	await phone.keyboard.press('Escape');
	await expectSettingsNamed(phone, 'Phone');

	// No seat named by hand: Deal puts the phone's name on seat 1, and the phone sits there.
	// Shown on the phones alone, the Storyteller stays on the board (Trevor, 2026-12-23).
	await dealToEveryone(page, { show: 'phones' });
	await expect(page).toHaveURL(new RegExp(`${board}(#.*)?$`));
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '1');
	await expect(phone.getByTestId('your-character')).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`${board}(#.*)?$`));
	await expect(page.getByRole('button', { name: /^Seat 1: Phone/ })).toBeVisible();
	await phoneContext.close();
});

// Plan H2 (Trevor, 2026-10-26: "no draw, just good or evil"): the town knows a Traveller's
// character (https://wiki.bloodontheclocktower.com/Travellers), so their phone shows only the
// alignment the Storyteller chose.
test('a Traveller’s phone holds to see only "You are Evil"', async ({
	page,
	browser
}, testInfo) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;

	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Sam');
	await phone.keyboard.press('Escape');
	await nameSeat(page, board, 1, 'Sam');
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '1');
	await expectSettingsNamed(phone, 'Sam');
	await page.goto(`${board}/players`);
	// The Storyteller's page is back in the room once it lists Sam's phone; the warning reads
	// the room's phones, so it waits for them.
	await expect(
		page.getByTestId('room-player').first().getByTestId('room-player-phone')
	).toHaveAttribute('data-phone', 'here');
	await page.getByTestId('roles-show').tap();
	// No seat has a character yet, and only Sam's has a phone (Trevor, 2026-10-31).
	const warning = notEveryone(page);
	await expect(warning.getByTestId('roles-gap').first()).toContainText('Sam');
	await expect(warning.getByTestId('roles-gap').first()).toHaveText(/Sam\s*No character$/);
	await warning.getByRole('button', { name: 'Confirm' }).tap();

	// The Storyteller makes seat 1 the Thief, evil, with no draw.
	await page.goto(board);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	await page
		.locator('[data-scope="drawer"][data-part="content"]')
		.getByRole('button', { name: 'Choose' })
		.first()
		.tap();
	await page
		.getByRole('dialog', { name: 'Character for Sam' })
		.getByRole('button', { name: /^Thief/ })
		.tap();
	await page.getByRole('dialog', { name: 'Alignment' }).getByRole('button', { name: 'Evil' }).tap();

	await phone.getByTestId('your-character').tap();
	const card = phone.getByRole('dialog', { name: 'Your character' });
	const hold = card.getByTestId('role-hold');
	await expect(card).not.toContainText('You are Evil');
	await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	await expect(hold).toHaveText('You are Evil');
	await expect(card.getByTestId('role-name')).toHaveText('');
	await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	await expect(card).not.toContainText('You are Evil');
	await phoneContext.close();
});
