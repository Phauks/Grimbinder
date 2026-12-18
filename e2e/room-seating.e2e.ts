import { seatingTools } from './seating.ts';
import { expectInRoom } from './player-status.ts';
import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type TestInfo
} from '@playwright/test';
import { openProfile, setPlayerName } from './player-name.ts';
import { pickScript, toBoard, chooseScript } from './new-game.ts';
import { pickNumber } from './number-select.ts';
import { paneButton } from './players.ts';

// Seating on the grim (plan J38; Trevor, 2026-10-29 22:36: "yes to drag circle, yes to claim",
// with no left and right): while seating is open each phone drags its own disc onto the seat it
// wants, which lights up, and the drop takes that seat's place (Trevor, 2026-10-31: not between
// seats), or into a space to move its seat there. Seating is one mode on the Storyteller's board
// (Trevor, 2026-10-31), seating unlocked from the start; Done locks seating,
// then a phone taps an open seat.

async function openRoom(page: Page) {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	return code;
}

/** Names a seat on the board, which seats the phone with that name. */
async function nameSeat(page: Page, number: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

async function enterSeating(page: Page) {
	await paneButton(page, 'Seats', 'Seating');
	await expect(seatingTools(page)).toContainText('Seating');
}

async function leaveSeating(page: Page) {
	const toolbar = seatingTools(page);
	await toolbar.getByRole('button', { name: 'Done' }).tap();
	await expect(toolbar.getByRole('button', { name: /^(Lock|Unlock) seating$/ })).toHaveCount(0);
}

async function joinAs(browser: Browser, testInfo: TestInfo, code: string, name: string) {
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	await phone.getByRole('tab', { name: 'Grim' }).tap();
	return phone;
}

async function centre(locator: Locator) {
	const box = (await locator.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('phones drag their own seat while seating is open, then claim an open seat once locked', async ({
	page,
	browser
}, testInfo) => {
	// Two phones join, one after the other.
	test.slow();
	const code = await openRoom(page);
	await nameSeat(page, 1, 'Cy');
	await nameSeat(page, 2, 'Eve');
	const phone = await joinAs(browser, testInfo, code, 'Ana');
	const seats = phone.getByTestId('grim-seat');
	const line = phone.getByTestId('seating-line');
	await expect(phone.getByTestId('seating-disc')).toHaveCount(0);

	await enterSeating(page);
	// Every Seating control in the top bar, alike (Trevor, 2026-11-01). While phones may move
	// their seats it offers Lock seating; an open padlock shows the state, never a colour
	// (Trevor, 2026-11-06).
	const tools = seatingTools(page);
	const lock = tools.getByRole('button', { name: 'Lock seating' });
	const unlock = tools.getByRole('button', { name: 'Unlock seating' });
	await expect(lock).toBeVisible();
	await expect(lock).not.toHaveAttribute('aria-pressed');
	const fill = (button: Locator) =>
		button.evaluate((el) => {
			const style = getComputedStyle(el);
			return [style.backgroundColor, style.boxShadow];
		});
	const countOff = tools.getByRole('button', { name: 'Count off' });
	expect(await fill(lock)).toEqual(await fill(countOff));
	// The rotate box has the same edge as its neighbours, drawn over its halves so a board
	// background never hides it (Trevor, 2026-11-06: "missing outside border").
	const rotateEdge = await tools
		.getByRole('group', { name: 'Rotate players' })
		.evaluate((el) => getComputedStyle(el, '::after').boxShadow);
	expect(rotateEdge).toBe((await fill(countOff))[1]);
	// Ana has no seat yet, so the line says what to do (Trevor, 2026-11-16).
	await expect(line).toHaveText('Drag your seat to where you sit');
	await page.screenshot({ path: `test-results/seating-top-bar-${testInfo.project.name}.png` });
	// Words beside the icons on a tablet, icons only on a phone (Trevor, 2026-11-01), and
	// all seven tools fit across the bar either way.
	const toolbar = seatingTools(page);
	const words = toolbar.getByText('Lock seating', { exact: true });
	if (testInfo.project.name === 'tablet') await expect(words).toBeVisible();
	else await expect(words).toBeHidden();
	const fits = await toolbar.evaluate((bar) => bar.scrollWidth <= bar.clientWidth);
	expect(fits).toBe(true);
	for (const tool of await toolbar.locator('button').all()) {
		const box = (await tool.boundingBox())!;
		const bar = (await toolbar.boundingBox())!;
		expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width + 1);
	}
	// A tablet is used in landscape (Trevor, 2026-11-01): the words at full size, still all on
	// the bar. The Game pane beside the board (2026-11-16) leaves no room for the mode's title.
	const portrait = page.viewportSize()!;
	if (testInfo.project.name === 'tablet') {
		await page.setViewportSize({ width: portrait.height, height: portrait.width });
		await expect(words).toBeVisible();
		expect(await toolbar.evaluate((bar) => bar.scrollWidth <= bar.clientWidth)).toBe(true);
		await page.screenshot({ path: 'test-results/seating-top-bar-landscape.png' });
		await page.setViewportSize(portrait);
	}

	const disc = phone.getByTestId('seating-disc');
	const target = phone.getByTestId('seating-target');
	async function dragTo(to: { x: number; y: number }) {
		const from = await centre(disc);
		await phone.mouse.move(from.x, from.y);
		await phone.mouse.down();
		await phone.mouse.move(to.x, to.y, { steps: 8 });
	}

	// Held away from every seat, nothing lights up and the drop changes nothing.
	const middle = await centre(disc);
	await dragTo({ x: middle.x + 4, y: middle.y + 12 });
	await expect(target).toHaveCount(0);
	await expect(line).toHaveText('Drag your seat to where you sit');
	await phone.mouse.up();

	// A phone with no seat drags its disc onto Eve's seat: it lights up and the line names it.
	await dragTo(await centre(seats.nth(1)));
	await expect(target).toHaveAttribute('data-seat', '2');
	await expect(line).toHaveText(/^Sit in Seat 2\s*Eve$/);
	await phone.mouse.up();
	await expect(target).toHaveCount(0);
	// The board seats the phone in that place, Eve moves one along, and every grim shows it.
	await expect(seats.nth(1)).toHaveAttribute('aria-label', /^Seat 2: Ana/);
	await expect(seats.nth(2)).toHaveAttribute('aria-label', /^Seat 3: Eve/);
	await expect(page.getByRole('button', { name: /^Seat 2: Ana/ })).toBeVisible();

	// Dropped in a space, Ana's seat moves there on every grim, keeping its place in the order.
	const town = (await phone.getByTestId('player-grim').boundingBox())!;
	const spot = { x: town.x + town.width * 0.5, y: town.y + town.height * 0.45 };
	await dragTo(spot);
	await expect(target).toHaveCount(0);
	await expect(line).toHaveText('Move your seat here');
	await phone.mouse.up();
	await expect
		.poll(async () => {
			const at = await centre(seats.nth(1));
			return Math.hypot(at.x - spot.x, at.y - spot.y);
		})
		.toBeLessThan(town.width * 0.05);
	await expect(seats.nth(1)).toHaveAttribute('aria-label', /^Seat 2: Ana/);

	// Onto an open seat, the two swap, places and all: the chair Ana left is the empty one.
	await dragTo(await centre(seats.nth(4)));
	await expect(target).toHaveAttribute('data-seat', '5');
	await expect(line).toHaveText('Sit in Seat 5');
	await phone.mouse.up();
	await expect(seats.nth(4)).toHaveAttribute('aria-label', /^Seat 5: Ana/);
	await expect(seats.nth(2)).toHaveAttribute('aria-label', /^Seat 3: Eve/);
	await expect(page.getByRole('button', { name: /^Seat 5: Ana/ })).toBeVisible();
	await expect
		.poll(async () => {
			const at = await centre(seats.nth(1));
			return Math.hypot(at.x - spot.x, at.y - spot.y);
		})
		.toBeLessThan(town.width * 0.05);

	// The switch off: no more dragging. Done leaves Seating with seating locked.
	await lock.tap();
	await expect(unlock).toBeVisible();
	// The tap's hover wash clears once the pointer leaves, a frame or so later on CI's tablet.
	await page.mouse.move(0, 0);
	const plain = await fill(countOff);
	await expect.poll(() => fill(unlock)).toEqual(plain);
	await expect(line).toHaveCount(0);
	await unlock.tap();
	await expect(lock).toBeVisible();
	await expect(line).toHaveText('Seating is open');
	await leaveSeating(page);
	await expect(line).toHaveCount(0);
	// Locked, a phone with no seat taps an open one to sit there.
	const bo = await joinAs(browser, testInfo, code, 'Bo');
	await bo.getByTestId('grim-seat').nth(1).tap();
	const ask = bo.getByRole('alertdialog', { name: 'Sit in Seat 2?' });
	await expect(ask.getByTestId('seating-claim')).toHaveText(/^Between\s*Cy\s*and\s*Eve$/);
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(bo.getByTestId('grim-seat').nth(1)).toHaveAttribute('aria-label', /^Seat 2: Bo/);
	await expect(page.getByRole('button', { name: /^Seat 2: Bo/ })).toBeVisible();

	await phone.context().close();
	await bo.context().close();
});

test('Character selection opens Seating, and Done comes back to it', async ({ page }) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	const setup = page.url();
	await page.getByRole('button', { name: 'Seating' }).tap();
	await expect(seatingTools(page)).toContainText('Seating');
	const bar = seatingTools(page);
	// No room open yet, so seating starts locked.
	await expect(bar.getByRole('button', { name: 'Unlock seating' })).toBeVisible();
	// Add seat is there too: it places a seat, then comes back to Seating (Trevor, 2026-11-01).
	const seats = page.getByRole('button', { name: /^Seat \d+/ });
	const before = await seats.count();
	await bar.getByRole('button', { name: 'Add seat' }).tap();
	// No "Add a seat" hint covers the board (Trevor, 2026-11-02); the spots show where to tap.
	await expect(page.getByRole('status').filter({ hasText: 'Add a seat' })).toHaveCount(0);
	await page
		.getByRole('button', { name: /^Place between/ })
		.first()
		.tap();
	await expect(bar.getByRole('button', { name: 'Unlock seating' })).toBeVisible();
	await expect(seats).toHaveCount(before + 1);
	// Unlock seating and Count off work before anyone joins: they open the room first (Trevor,
	// 2026-11-02: "Even if no one is in the room yet").
	const open = bar.getByRole('button', { name: 'Unlock seating' });
	await expect(open).toBeEnabled();
	await open.tap();
	await expect(bar.getByRole('button', { name: 'Lock seating' })).toBeVisible();
	await bar.getByRole('button', { name: 'Count off' }).tap();
	const sheet = page.getByRole('dialog', { name: 'Count off' });
	await expect(sheet.getByTestId('count-off-host')).toBeVisible();
	await expect(sheet.getByRole('button', { name: 'Done' })).toBeEnabled();
	await sheet.getByRole('button', { name: 'Cancel' }).tap();
	await expect(sheet).toBeHidden();
	await leaveSeating(page);
	await expect(page).toHaveURL(setup);
});

test('Done in Seating ends a seat still waiting for its place, with its Cancel and spots', async ({
	page
}) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await enterSeating(page);
	const bar = page.getByRole('toolbar', { name: 'Grimoire' });
	const spots = page.getByRole('button', { name: /^Place between/ });
	await seatingTools(page).getByRole('button', { name: 'Add seat' }).tap();
	await expect(spots.first()).toBeVisible();
	await expect(bar.getByRole('button', { name: 'Cancel' })).toBeVisible();
	// A phone's bar swaps to the seat's own Cancel; beside the board the pane keeps Done
	// (Trevor, 2026-12-17: after Done, Cancel and the spots between seats stayed).
	const done = page.getByTestId('pane-seats').getByRole('button', { name: 'Done' });
	await ((await done.isVisible()) ? done : bar.getByRole('button', { name: 'Cancel' })).tap();
	await expect(spots).toHaveCount(0);
	await expect(bar.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
});

test('the bag draw opens Seating as Character selection does, and Done comes back to the draw', async ({
	page
}) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	await pickNumber(page, 'Players', 5);
	for (const name of ['Washerwoman', 'Empath', 'Monk', 'Poisoner', 'Imp'])
		await page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]')).tap();
	await page.getByRole('button', { name: 'Build bag' }).tap();
	await expect(page).toHaveURL(/\/draw$/);
	const draw = page.url();
	// The same button in the same place as Character selection's (Trevor, 2026-11-06), on screen
	// with the draw's other title buttons and none covering another.
	const seating = page.getByRole('button', { name: 'Seating', exact: true });
	for (const name of ['Seating', 'Deal', 'Add late player', 'Lock the draw']) {
		const button = page.getByRole('button', { name, exact: true });
		await expect(button).toBeInViewport({ ratio: 1 });
		const box = (await button.boundingBox())!;
		const covered = await page.evaluate(
			({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'),
			{ x: box.x + box.width / 2, y: box.y + box.height / 2 }
		);
		expect(covered).toBe(name);
	}
	// Six buttons still leave "Draw" its line beside them, never broken mid-word.
	const lines = await page.getByRole('heading', { level: 1, name: 'Draw' }).evaluate((h) => {
		const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
		let text = walker.nextNode();
		while (text && !text.textContent?.trim()) text = walker.nextNode();
		const range = document.createRange();
		range.selectNodeContents(text!);
		return range.getClientRects().length;
	});
	expect(lines).toBe(1);
	// And on the line of the buttons (setup.e2e: "Draw keeps its cog and Share on the heading line").
	const title = (await page.getByRole('heading', { level: 1, name: 'Draw' }).boundingBox())!;
	const seatingBox = (await seating.boundingBox())!;
	expect(seatingBox.y + seatingBox.height / 2).toBeGreaterThan(title.y);
	expect(seatingBox.y + seatingBox.height / 2).toBeLessThan(title.y + title.height);
	await seating.tap();
	// Arranging seats is not leaving the draw, so it doesn't ask.
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	await expect(seatingTools(page)).toContainText('Seating');
	await leaveSeating(page);
	await expect(page).toHaveURL(draw);
	await expect(page.getByRole('button', { name: /^Tile \d+$/ })).toHaveCount(5);
});

test('the seat the room gives a phone has a ring on its Grim, with no way to mark another', async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-27): a steady ring on the player's own seat. Players are seated by the
	// room now, so the seat sheet's "This is me" is gone (Trevor, 2026-10-31).
	const code = await openRoom(page);
	await nameSeat(page, 2, 'Ana');
	const phone = await joinAs(browser, testInfo, code, 'Ana');
	const seat = phone.getByTestId('grim-seat').nth(1);
	await expect(seat).toHaveAttribute('data-mine');
	await expect(phone.locator('[data-testid="grim-seat"][data-mine]')).toHaveCount(1);
	await expect(seat).toHaveAttribute('aria-label', /, you$/);
	const disc = seat.locator('.disc');
	await expect(disc).toHaveCSS('outline-style', 'solid');
	await expect(disc).toHaveCSS('animation-name', 'none');
	await phone.getByTestId('grim-seat').nth(2).tap();
	const sheet = phone.getByRole('dialog', { name: /^Seat 3/ });
	await expect(sheet.getByTestId('seat-note')).toBeVisible();
	await expect(sheet.getByText('This is me', { exact: true })).toHaveCount(0);
	await phone.context().close();
});

test('a phone with no seat lands on its Grim with the open seats ringed, and Select seat brings it back', async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-11-16: players joining didn't know they should pick a seat. A phone with a
	// seat to pick opens on the Grim tab; on another tab the status box says Select seat.
	test.slow();
	const code = await openRoom(page);
	await nameSeat(page, 1, 'Cy');
	await nameSeat(page, 2, 'Eve');
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	const grimTab = phone.getByRole('tab', { name: 'Grim' });
	await expect(grimTab).toHaveAttribute('aria-selected', 'true');
	await expectInRoom(phone);
	// With no name it can't sit, so the middle asks for one (Trevor, 2026-11-16: "make it so
	// they are notified to create a name if they don't have one").
	await expect(phone.getByTestId('seating-offered')).toHaveCount(0);
	await phone.getByRole('button', { name: 'Set your name' }).tap();
	const naming = phone.getByRole('dialog', { name: 'Your name' });
	await naming.getByRole('textbox', { name: 'Your name' }).fill('Ana');
	await naming.getByRole('button', { name: 'Save' }).tap();
	await expect(phone.getByRole('button', { name: 'Set your name' })).toHaveCount(0);
	// Named, the open seats are ringed and the middle says to tap one.
	const offered = phone.getByTestId('seating-offered');
	const seats = await phone.getByTestId('grim-seat').count();
	await expect(offered).toHaveCount(seats - 2);
	await expect(phone.getByTestId('seating-line')).toHaveText('Tap an open seat');

	// On the Script tab, Select seat in the game status's place turns back to the Grim, and
	// the row keeps its one box, so nothing moves.
	const ask = phone.getByTestId('select-seat');
	await expect(ask).toHaveCount(0);
	await phone.getByRole('tab', { name: 'Script' }).tap();
	await expect(ask).toHaveText('Select seat');
	await expectInRoom(phone);
	const game = (await phone.getByTestId('players-status').boundingBox())!;
	const box = (await ask.boundingBox())!;
	expect(Math.abs(box.width - game.width)).toBeLessThan(2);
	await ask.tap();
	await expect(grimTab).toHaveAttribute('aria-selected', 'true');
	await expect(ask).toHaveCount(0);

	// Sitting ends it: no rings, and the Script tab's status box is empty again.
	await phone.getByTestId('grim-seat').nth(2).tap();
	await phone
		.getByRole('alertdialog', { name: 'Sit in Seat 3?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(phone.getByTestId('grim-seat').nth(2)).toHaveAttribute('aria-label', /^Seat 3: Ana/);
	await expect(offered).toHaveCount(0);
	await expect(phone.getByTestId('seating-line')).toHaveCount(0);
	await phone.getByRole('tab', { name: 'Script' }).tap();
	await expect(phone.getByTestId('players-status')).toBeVisible();
	await expect(ask).toHaveCount(0);

	// The seat's ⋯ gives it up again (Trevor, 2026-12-03: "Once picked a seat, cannot leave a
	// seat?"): the seat is open, and the phone, still in the room, may pick one again.
	await phone.getByRole('tab', { name: 'Grim' }).tap();
	await phone.getByTestId('grim-seat').nth(2).tap();
	const sheet = phone.getByRole('dialog', { name: 'Seat 3 · Ana' });
	await sheet.getByRole('button', { name: 'More for this seat' }).tap();
	await phone.getByRole('menuitem', { name: 'Leave this seat' }).tap();
	await phone.keyboard.press('Escape');
	await expect(phone.getByTestId('grim-seat').nth(2)).not.toHaveAttribute(
		'aria-label',
		/^Seat 3: Ana/
	);
	await expect(offered).toHaveCount(seats - 2);
	await expect(phone.getByTestId('seating-line')).toHaveText('Tap an open seat');
	await expectInRoom(phone);
	await phone.context().close();
});
