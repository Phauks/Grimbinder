import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { openTableSession, openTableView } from './table-rooms.ts';

/**
 * The open table (plan M204; Trevor, 2026-12-26, picked "A Table fills the screen"): pieces
 * people in a room move by hand. What each act does to the table is checked in
 * src/lib/core/open-table/, and what each device is sent in worker/room-table.test.ts; this
 * checks the screen.
 */
const NAME_KEY = 'grim-games-room-name';

async function named(page: Page, name: string): Promise<Page> {
	await page.addInitScript(
		([key, value]) => localStorage.setItem(key, JSON.stringify(value)),
		[NAME_KEY, name]
	);
	return page;
}

async function comes(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string
): Promise<Page> {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await named(await context.newPage(), name);
	await phone.goto(`/join/${code}`);
	return phone;
}

/** Opens the table from this device's Room, and gives the room's code. */
async function openTable(page: Page, name: string): Promise<string> {
	await named(page, name);
	await page.goto('/room');
	const shown = page.getByTestId('room-code').first();
	await expect(shown).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	const code = (await shown.textContent())!.replace(/\s/g, '');
	await page.getByTestId('room-open-table').tap();
	await expect(page).toHaveURL(/\/open-table$/);
	return code;
}

const piece = (page: Page, name: string | RegExp) =>
	page.getByTestId('open-table-surface').getByRole('button', { name });

async function add(
	page: Page,
	words: string,
	{ shape = 'Card', count = 1 }: { shape?: string; count?: number } = {}
): Promise<void> {
	await page.getByTestId('open-table-add').tap();
	const sheet = page.getByRole('dialog', { name: 'Add a piece' });
	await sheet.getByTestId('open-table-shape').tap();
	await page.getByRole('option', { name: shape, exact: true }).tap();
	await sheet.getByRole('textbox', { name: 'Words on it' }).fill(words);
	if (count > 1) {
		await sheet.getByTestId('open-table-count').tap();
		await page.getByRole('option', { name: String(count), exact: true }).tap();
	}
	await sheet.getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(sheet).toBeHidden();
	await expect(piece(page, words).first()).toBeVisible();
}

/** Drags a piece by hand to this share of the table's room, past the slip a press allows. */
async function drag(page: Page, name: string, to: { x: number; y: number }): Promise<void> {
	const from = (await piece(page, name).boundingBox())!;
	const room = (await page.getByTestId('open-table-surface').boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(room.x + room.width * to.x, room.y + room.height * to.y, { steps: 5 });
	await page.mouse.up();
}

/** Where a piece is, as a share of the table's own cloth, which is the same on every device. */
const placeOn = (page: Page, name: string) =>
	piece(page, name).evaluate((node) => {
		const cloth = node.parentElement!.getBoundingClientRect();
		const box = node.getBoundingClientRect();
		const share = (at: number, start: number, size: number) =>
			Math.round(((at - start) / size) * 100);
		return [
			share(box.x + box.width / 2, cloth.x, cloth.width),
			share(box.y + box.height / 2, cloth.y, cloth.height)
		];
	});

/** Chooses a piece: its actions are in the pane beside the table, or in a phone's sheet. */
async function choose(page: Page, name: string) {
	await piece(page, name).tap();
	const actions = page.getByTestId('piece-actions');
	await expect(actions).toBeVisible();
	return actions;
}
const closeSheet = async (page: Page) => {
	if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
};

test('opening a table stays on it when the room says something else first @data-check', async ({
	page
}) => {
	await named(page, 'Ann');
	await page.routeWebSocket(/\/api\/room\//, (ws) => {
		const server = ws.connectToServer();
		let before = '';
		server.onMessage((message) => {
			if (String(message).startsWith('{"type":"host-view"')) before = String(message);
			ws.send(message);
		});
		// The room as it was before the table comes once more, as it does on a slower connection.
		ws.onMessage((message) => {
			if (String(message).includes('"lobby-table"')) {
				expect(JSON.parse(before).lobby.table).toBeUndefined();
				ws.send(before);
				setTimeout(() => server.send(message), 1000);
			} else server.send(message);
		});
	});
	await page.goto('/open-table');
	await expect(page.getByTestId('open-table-add')).toBeEnabled();
	await expect(page).toHaveURL(/\/open-table$/);
});

test('everyone in the room moves, turns over and piles the same pieces', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openTable(page, 'Ann');
	await expect(page.getByText('Nothing on the table')).toBeVisible();
	// Someone who joins while the table is out comes straight to it.
	const bob = await comes(browser, testInfo, code, 'Bob');
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));
	for (const device of [page, bob])
		await expect(device.getByTestId('open-table-people')).toContainText(/Ann.*Bob/s);

	await add(page, 'Harbour');
	await expect(piece(bob, 'Harbour')).toBeVisible();
	await drag(bob, 'Harbour', { x: 0.3, y: 0.3 });
	const there = await placeOn(bob, 'Harbour');
	await expect.poll(() => placeOn(page, 'Harbour')).toEqual(there);

	// A piece let go over one of its shape joins it.
	await add(page, 'Lantern');
	const onto = (await piece(page, 'Harbour').boundingBox())!;
	const room = (await page.getByTestId('open-table-surface').boundingBox())!;
	await drag(page, 'Lantern', {
		x: (onto.x + onto.width / 2 - room.x) / room.width,
		y: (onto.y + onto.height / 2 - room.y) / room.height
	});
	for (const device of [page, bob]) {
		await expect(device.getByTestId('open-table-piece')).toHaveCount(1);
		await expect(piece(device, 'Lantern')).toContainText('×2');
	}

	// Face down, neither device says what it is.
	const actions = await choose(page, 'Lantern');
	await expectAccessible(page);
	await actions.getByRole('button', { name: 'Turn over' }).tap();
	await expect(piece(bob, '2 cards')).toBeVisible();
	await expect(bob.getByTestId('open-table-surface')).not.toContainText(/Lantern|Harbour/);
	await actions.getByRole('button', { name: 'Take one' }).tap();
	await expect(bob.getByTestId('open-table-piece')).toHaveCount(2);
	await closeSheet(page);

	// Undo takes back what anyone did last.
	await bob.getByTestId('open-table-undo').tap();
	await expect(page.getByTestId('open-table-piece')).toHaveCount(1);

	// Put away, everyone is back in the Room.
	await openTableSession(page);
	await page.getByRole('button', { name: 'Put the table away' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/room$/);
	await expect(bob).toHaveURL(new RegExp(`/room#${code}$`));
});

test('a locked piece stays put, and dragging it moves the table instead', async ({ page }) => {
	await openTable(page, 'Ann');
	await add(page, 'Map', { shape: 'Board' });
	const actions = await choose(page, 'Map');
	await actions.getByRole('button', { name: 'Lock' }).tap();
	await expect(actions.getByRole('button', { name: 'Unlock' })).toBeVisible();
	await closeSheet(page);
	const before = await placeOn(page, 'Map');
	const cloth = page.getByRole('group', { name: /^The table\./ });
	const start = (await cloth.boundingBox())!;
	await drag(page, 'Map', { x: 0.7, y: 0.5 });
	expect(await placeOn(page, 'Map')).toEqual(before);
	expect((await cloth.boundingBox())!.x).not.toBe(start.x);
	// The whole table again.
	await page.getByRole('button', { name: 'Fit the whole table' }).tap();
	const surface = (await page.getByTestId('open-table-surface').boundingBox())!;
	const whole = (await cloth.boundingBox())!;
	expect(whole.width).toBeLessThanOrEqual(surface.width + 1);
	expect(whole.height).toBeLessThanOrEqual(surface.height + 1);
});

test('cards are dealt into hands only their owners see, and played from them', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openTable(page, 'Ann');
	const bob = await comes(browser, testInfo, code, 'Bob');
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));
	await page.getByTestId('open-table-add').tap();
	const sheet = page.getByRole('dialog', { name: 'Add a piece' });
	await sheet.getByTestId('open-table-shape').tap();
	await page.getByRole('option', { name: 'Deck', exact: true }).tap();
	await sheet.getByRole('button', { name: 'Add', exact: true }).tap();

	const actions = await choose(page, 'Draw pile');
	await actions.getByRole('button', { name: 'Deal to all' }).tap();
	const held = (device: Page) => device.getByTestId('open-table-held');
	for (const device of [page, bob]) {
		await expect(held(device)).toHaveCount(1);
		await expect(device.getByText('Ann, 1 in hand')).toBeAttached();
	}
	const card = (await held(bob).getAttribute('aria-label'))!;
	expect(await held(page).getAttribute('aria-label')).not.toBe(card);

	// Only who looks inside sees what is there.
	await actions.getByRole('button', { name: 'Look through' }).tap();
	const look = page.getByTestId('open-table-look');
	await expect(look.getByRole('listitem')).toHaveCount(50);
	await expectAccessible(page);
	await look.getByRole('listitem').getByRole('button').first().tap();
	await look.getByRole('button', { name: 'Hand', exact: true }).tap();
	await expect(held(page)).toHaveCount(2);
	await expect(bob.getByTestId('open-table-look')).toHaveCount(0);
	await closeSheet(page);

	await held(bob).tap();
	await expectAccessible(bob);
	await bob.getByRole('button', { name: 'Play face up' }).tap();
	await expect(piece(page, card)).toBeVisible();
	await expect(held(bob)).toHaveCount(0);

	await openTableSession(page);
	await page.getByRole('button', { name: 'Collect every hand' }).tap();
	await expect(held(page)).toHaveCount(0);
});

test('dice are rolled, a counter counts and a clock runs for everyone', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openTable(page, 'Ann');
	const bob = await comes(browser, testInfo, code, 'Bob');
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));

	// A new counter says its number, and everyone sees each press.
	await add(page, 'Gold', { shape: 'Counter' });
	let actions = await choose(page, 'Gold, 0');
	await actions.getByRole('button', { name: '+10', exact: true }).tap();
	await actions.getByRole('button', { name: '-1', exact: true }).tap();
	await expect(piece(bob, 'Gold, 9')).toBeVisible();
	await actions.getByTestId('open-table-set').tap();
	await page.getByRole('option', { name: '1,500', exact: true }).tap();
	await expect(piece(bob, 'Gold, 1,500')).toContainText('1,500');
	await expectAccessible(page);
	await actions.getByRole('button', { name: 'Remove' }).tap();
	await expect(piece(bob, 'Gold')).toHaveCount(0);
	await closeSheet(page);

	// A clock counts down on every device from when it was started.
	await add(page, 'Bomb', { shape: 'Clock' });
	actions = await choose(page, 'Bomb');
	await expect(actions.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
	await actions.getByTestId('open-table-clock-shows').tap();
	await page.getByRole('option', { name: 'Countdown', exact: true }).tap();
	await expect(piece(bob, 'Bomb')).toContainText('1:00');
	await actions.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(piece(bob, 'Bomb')).toContainText(/0:5\d/);
	await actions.getByRole('button', { name: 'Pause', exact: true }).tap();
	await actions.getByRole('button', { name: 'Reset', exact: true }).tap();
	await expect(piece(bob, 'Bomb')).toContainText('1:00');
	await expectAccessible(page);
	await actions.getByRole('button', { name: 'Remove' }).tap();
	await expect(piece(bob, 'Bomb')).toHaveCount(0);
	await closeSheet(page);

	// Dice lie in a row, and a locked one keeps its side while the others roll.
	await add(page, 'Raid', { shape: 'Die', count: 2 });
	await expect(piece(bob, 'Raid, 6')).toHaveCount(2);
	await piece(page, 'Raid, 6').first().tap();
	actions = page.getByTestId('piece-actions');
	await actions.getByTestId('open-table-side').tap();
	await page.getByRole('option', { name: '3', exact: true }).tap();
	await expect(piece(bob, 'Raid, 3')).toHaveCount(1);
	await actions.getByRole('button', { name: 'Lock' }).tap();
	await expect(actions.getByRole('button', { name: 'Roll', exact: true })).toBeDisabled();
	await expectAccessible(page);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await actions.getByRole('button', { name: 'Roll all dice' }).tap();
	// On a phone the sheet is out of the way, so the roll is seen.
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.locator('[data-rolling]')).toHaveCount(1);
	await expect(page.locator('[data-rolling]')).toHaveCount(0);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(piece(bob, /^Raid, \d$/)).toHaveCount(2);
	await openTableView(bob, 'Log');
	await expect(bob.getByTestId('open-table-log')).toContainText(/rolled \d/);
});

test('cards are discarded, looked through and shuffled back in, and removed ones stay out', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openTable(page, 'Ann');
	const bob = await comes(browser, testInfo, code, 'Bob');
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));
	await page.getByTestId('open-table-add').tap();
	const sheet = page.getByRole('dialog', { name: 'Add a piece' });
	await sheet.getByTestId('open-table-shape').tap();
	await page.getByRole('option', { name: 'Deck', exact: true }).tap();
	await sheet.getByRole('button', { name: 'Add', exact: true }).tap();

	// The first discard makes the pile beside the deck, for everyone.
	let actions = await choose(page, 'Draw pile');
	await actions.getByRole('button', { name: 'Discard one' }).tap();
	await actions.getByRole('button', { name: 'Discard one' }).tap();
	await actions.getByRole('button', { name: 'Remove one' }).tap();
	await expect(piece(bob, /^Discard pile, /)).toContainText('×2');
	await expect(piece(bob, /^Removed cards, /)).toBeVisible();

	// The draw pile says what is left in it, and its order only when asked for.
	await actions.getByRole('button', { name: 'Look through' }).tap();
	const look = page.getByTestId('open-table-look');
	const cards = look.getByRole('listitem');
	await expect(cards).toHaveCount(49);
	await expect(look).toContainText('Order hidden');
	await expectAccessible(page);
	const first = (await cards.first().getByRole('button').getAttribute('aria-label'))!;
	await look.getByRole('button', { name: 'Show order' }).tap();
	await expect(look).toContainText('Top card first');
	await expect(cards.first().getByRole('button')).toHaveAccessibleName(/, number 1$/);
	await look.getByRole('button', { name: 'Hide order' }).tap();
	await expect(cards.first().getByRole('button')).toHaveAccessibleName(first);

	// Another pile: on the table beside the sidebar, or in the phone's own sheet.
	const tab = page.getByRole('tab', { name: /^Discard/ });
	if (await tab.count()) await tab.tap();
	else await piece(page, /^Discard pile, /).tap();
	await expect(cards).toHaveCount(2);
	await cards.last().getByRole('button').tap();
	await look.getByRole('button', { name: 'Read it' }).tap();
	const reader = page.getByRole('dialog').filter({ has: page.getByTestId('card-reader') });
	await expect(reader).toContainText('Discard pile');
	await reader.getByRole('button', { name: 'Close' }).tap();
	await expect(reader).toBeHidden();
	await expect(look.getByRole('button', { name: 'Discard', exact: true })).toBeDisabled();
	await look.getByRole('button', { name: 'Draw, top' }).tap();
	await expect(cards).toHaveCount(1);
	await page.getByRole('button', { name: 'Back', exact: true }).tap();
	await closeSheet(page);

	// Shuffled back in, the discard pile keeps its place and the removed card stays where it is.
	actions = await choose(page, 'Draw pile');
	await actions.getByRole('button', { name: 'Discards in' }).tap();
	await expect(piece(bob, 'Draw pile')).toContainText('×51');
	await expect(piece(bob, 'Discard pile')).toHaveText('Discard');
	await expect(piece(bob, /^Removed cards, /)).toBeVisible();

	// Its settings decide what looking through it shows.
	await actions.getByRole('button', { name: 'Settings' }).tap();
	await expectAccessible(page);
	await page.getByTestId('pile-looking').tap();
	await page.getByRole('option', { name: 'Only how many' }).tap();
	await page.getByRole('button', { name: 'Back', exact: true }).tap();
	await expect(actions.getByRole('button', { name: 'Look through' })).toBeDisabled();
});
