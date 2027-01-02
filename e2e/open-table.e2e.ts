import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type TestInfo
} from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { openTableSession, openTableTab, openTableView } from './table-rooms.ts';
import { openBand } from './theme.ts';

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
/** Where each of these is on the table, in its own units. */
const placesOf = (pieces: Locator) =>
	pieces.evaluateAll((nodes) =>
		nodes.map((node) => [(node as HTMLElement).style.left, (node as HTMLElement).style.top].join())
	);
/** Opens what can be done with the picked die: on a phone from the bar, as no pane shows it. */
const moreOf = async (page: Page) => {
	const more = page.getByRole('button', { name: 'More for this die' });
	if (await more.count()) await more.tap();
};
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

	const actions = await choose(page, '52 cards');
	await actions.getByRole('button', { name: 'Deal to all' }).tap();
	const held = (device: Page) => device.getByTestId('open-table-held');
	for (const device of [page, bob]) {
		await expect(held(device)).toHaveCount(1);
		await expect(device.getByText('Ann, 1 in hand')).toBeAttached();
	}
	const card = (await held(bob).getAttribute('aria-label'))!;
	expect(await held(page).getAttribute('aria-label')).not.toBe(card);

	// Only who looks inside sees what is there.
	await actions.getByRole('button', { name: 'Look inside' }).tap();
	const look = page.getByTestId('open-table-look');
	await expect(look.getByRole('listitem')).toHaveCount(50);
	await expectAccessible(page);
	await look.getByRole('button').first().tap();
	await look.getByRole('button', { name: 'To my hand' }).tap();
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
	const bar = page.getByTestId('open-table-dice-bar');
	await expect(bar.getByRole('button', { name: 'Roll 1' })).toBeEnabled();
	await moreOf(page);
	actions = page.getByTestId('piece-actions');
	await actions.getByTestId('open-table-side').tap();
	await page.getByRole('option', { name: '3', exact: true }).tap();
	await expect(piece(bob, 'Raid, 3')).toHaveCount(1);
	await actions.getByRole('button', { name: 'Lock' }).tap();
	await expect(actions.getByRole('button', { name: 'Roll', exact: true })).toBeDisabled();
	await expectAccessible(page);
	await closeSheet(page);
	await expect(bar.getByRole('button', { name: 'Roll 0' })).toBeDisabled();
	await piece(page, 'Raid, 3').tap();
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await bar.getByRole('button', { name: 'Roll all' }).tap();
	await expect(page.locator('[data-rolling]')).toHaveCount(1);
	await expect(page.locator('[data-rolling]')).toHaveCount(0);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(piece(bob, /^Raid, \d$/)).toHaveCount(2);
	await openTableView(bob, 'Log');
	await expect(bob.getByTestId('open-table-log')).toContainText(/rolled \d/);
});

test('dice are picked, rolled in a tray and sorted, the same for everyone', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openTable(page, 'Ann');
	const bob = await comes(browser, testInfo, code, 'Bob');
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));
	const bar = page.getByTestId('open-table-dice-bar');
	// Always there, and off until there is a die.
	await expect(bar.getByRole('button', { name: 'Roll all' })).toBeDisabled();
	await expect(bar.getByRole('button', { name: 'Sort' })).toBeDisabled();

	await add(page, 'Felt', { shape: 'Dice tray' });
	await add(page, 'Raid', { shape: 'Die', count: 3 });
	const raid = (on: Page) => piece(on, /^Raid, \d$/);
	await expect(raid(bob)).toHaveCount(3);
	// Solid ones, drawn over the table on both devices.
	await expect(page.getByTestId('open-table-dice')).toBeVisible();
	await expect(bob.getByTestId('open-table-dice')).toBeVisible();

	// Two are picked, one of them put back, and only the other is rolled.
	await raid(page).nth(0).tap();
	await raid(page).nth(2).tap();
	await expect(bar.getByRole('button', { name: 'Roll 2' })).toBeEnabled();
	await raid(page).nth(2).tap();
	await expect(raid(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
	// Looked at from nearer, where a phone's dice are large enough to press for anyone.
	const near = (await raid(page).nth(1).boundingBox())!;
	await page.mouse.move(near.x + near.width / 2, near.y + near.height / 2);
	await page.mouse.wheel(0, -300);
	await expect.poll(async () => (await raid(page).nth(1).boundingBox())!.width).toBeGreaterThan(28);
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Fit the whole table' }).tap();
	const before = await placesOf(raid(page));
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await bar.getByRole('button', { name: 'Roll 1' }).tap();
	await expect(page.locator('[data-rolling]')).toHaveCount(1);
	await expect(page.locator('[data-rolling]')).toHaveCount(0);
	await expect(bar.getByRole('button', { name: 'Roll all' })).toBeEnabled();
	const after = await placesOf(raid(page));
	expect(after.slice(1)).toEqual(before.slice(1));

	// All of them, which come to lie at the same places for both, inside the tray.
	await bar.getByRole('button', { name: 'Roll all' }).tap();
	await expect(page.locator('[data-rolling]')).toHaveCount(1);
	await expect(page.locator('[data-rolling]')).toHaveCount(0);
	await expect.poll(async () => await placesOf(raid(bob))).toEqual(await placesOf(raid(page)));
	const felt = (await piece(page, 'Felt').boundingBox())!;
	for (const die of await raid(page).all()) {
		const box = (await die.boundingBox())!;
		const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		expect(middle.x).toBeGreaterThan(felt.x);
		expect(middle.x).toBeLessThan(felt.x + felt.width);
		expect(middle.y).toBeGreaterThan(felt.y);
		expect(middle.y).toBeLessThan(felt.y + felt.height);
	}

	// Sorted, they lie in a row by their numbers.
	await bar.getByRole('button', { name: 'Sort' }).tap();
	const row = async (on: Page) =>
		(
			await raid(on).evaluateAll((dice) =>
				dice.map((die) => ({
					x: Number.parseFloat((die as HTMLElement).style.left.replace('calc(', '')),
					up: Number(die.getAttribute('aria-label')!.at(-1))
				}))
			)
		)
			.sort((a, b) => a.x - b.x)
			.map(({ up }) => up);
	await expect
		.poll(async () => {
			const ups = await row(bob);
			return ups.every((up, i) => !i || ups[i - 1] <= up);
		})
		.toBe(true);
	await expect(bob.locator('[data-testid="open-table-piece"][aria-label="Felt"]')).toBeVisible();

	// Up close each has a place of its own, and none of them moves on the table.
	const lay = await placesOf(raid(page));
	const up = page.getByTestId('open-table-big-roll');
	await bar.getByTestId('open-table-big').tap();
	await expect(up.getByRole('button')).toHaveCount(3);
	const boxes = await Promise.all(
		(await up.getByRole('button').all()).map((die) => die.boundingBox())
	);
	boxes.forEach((a, i) =>
		boxes.slice(0, i).forEach((b) => {
			const clear = Math.abs(a!.x - b!.x) >= a!.width || Math.abs(a!.y - b!.y) >= a!.height;
			expect(clear).toBe(true);
		})
	);
	await up.getByRole('button').first().tap();
	await expectAccessible(page);
	await bar.getByRole('button', { name: 'Roll 1' }).tap();
	await expect(page.locator('[data-rolling]')).toHaveCount(1);
	await expect(page.locator('[data-rolling]')).toHaveCount(0);
	await bar.getByTestId('open-table-big').tap();
	await expect(up).toHaveCount(0);
	expect(await placesOf(raid(page))).toEqual(lay);

	// Another look is chosen in Theme, and kept.
	await openTableTab(page, 'Theme');
	await openBand(page.getByTestId('theme-panel'), 'Dice');
	await page.getByTestId('dice-looks').getByText('Marble').tap();
	await expect(page.getByTestId('dice-looks').getByRole('radio', { name: 'Marble' })).toBeChecked();
	await expectAccessible(page);
});

/** The hidden area on the table, by what it is called there. */
const areaOn = (page: Page, name: string | RegExp) =>
	page.getByTestId('hidden-area').getByRole('button', { name });
/** Drags what is here by this much, in CSS pixels. */
async function pull(page: Page, what: Locator, by: { x: number; y: number }): Promise<void> {
	const box = (await what.boundingBox())!;
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + by.x, y + by.y, { steps: 5 });
	await page.mouse.up();
}

test('a hidden area keeps its pieces from everyone who is not let in', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openTable(page, 'Ann');
	const bob = await comes(browser, testInfo, code, 'Bob');
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));

	// It comes with its corners out, and what is put in it is this person's own.
	await page.getByTestId('open-table-add').tap();
	const sheet = page.getByRole('dialog', { name: 'Add a piece' });
	await sheet.getByTestId('open-table-shape').tap();
	await page.getByRole('option', { name: 'Hidden area', exact: true }).tap();
	await expect(sheet.getByTestId('open-table-words')).toHaveValue(
		'Hides its pieces from other people.'
	);
	await expectAccessible(page);
	await sheet.getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(areaOn(page, 'Hidden area, Only you')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('[data-corner]')).toHaveCount(4);
	await expect(areaOn(bob, 'Hidden area, Ann')).toBeVisible();
	await add(page, 'Idol');
	await add(page, 'Map');
	await expect(piece(bob, 'Idol')).toHaveCount(0);
	await expectAccessible(bob);

	// Its tab moves it, with what is in it; a corner makes it bigger, and leaves that where it is.
	const area = page.getByTestId('hidden-area');
	const before = await placeOn(page, 'Idol');
	await pull(page, areaOn(page, 'Hidden area, Only you'), { x: 0, y: -60 });
	await expect.poll(async () => (await placeOn(page, 'Idol'))[1]).toBeLessThan(before[1]);
	await expect(piece(bob, 'Idol')).toHaveCount(0);
	const lies = await placeOn(page, 'Idol');
	const { width } = (await area.boundingBox())!;
	// The area that was dragged stays the chosen one, unless a press went elsewhere.
	if ((await page.locator('[data-corner]').count()) === 0) {
		await areaOn(page, 'Hidden area, Only you').tap();
		if (testInfo.project.name === 'phone') await closeSheet(page);
	}
	await pull(page, page.locator('[data-corner="1,1"]'), { x: 30, y: 20 });
	await expect.poll(async () => (await area.boundingBox())!.width).toBeGreaterThan(width + 20);
	expect(await placeOn(page, 'Idol')).toEqual(lies);

	// What the others can tell is set on it.
	await areaOn(page, 'Hidden area, Only you').tap();
	const actions = page.getByTestId('area-actions');
	await expect(actions).toContainText('2 pieces in it');
	await actions.getByTestId('area-known').tap();
	await page.getByRole('option', { name: 'How many', exact: true }).tap();
	await expect(areaOn(bob, 'Hidden area, Ann, 2 pieces in it')).toBeVisible();
	await actions.getByTestId('area-known').tap();
	await page.getByRole('option', { name: 'How many of each kind' }).tap();
	await expect(bob.getByTestId('hidden-area').locator('.back')).toHaveCount(1);
	await expectAccessible(page);

	// Someone who doesn't see in can't change it, until they are let in.
	await areaOn(bob, /^Hidden area/).tap();
	const bobs = bob.getByTestId('area-actions');
	await expect(bobs.getByRole('button', { name: 'Remove' })).toBeDisabled();
	await actions.getByText('Bob', { exact: true }).tap();
	await expect(actions.getByRole('checkbox', { name: 'Bob' })).toBeChecked();
	await expect(bobs.getByRole('button', { name: 'Remove' })).toBeEnabled();
	await closeSheet(bob);
	await expect(areaOn(bob, 'Hidden area, Everyone')).toBeVisible();
	await expect(piece(bob, 'Idol')).toBeVisible();
	await expectAccessible(bob);

	// Without the keyboard's help a hand can't be exact.
	await closeSheet(page);
	await areaOn(page, 'Hidden area, Everyone').focus();
	const { height } = (await area.boundingBox())!;
	await page.keyboard.press('Shift+ArrowDown');
	await expect.poll(async () => (await area.boundingBox())!.height).toBeGreaterThan(height);

	// Removed, it shows everyone what was in it, so that is asked first.
	await areaOn(page, 'Hidden area, Everyone').tap();
	await actions.getByRole('button', { name: 'Remove' }).tap();
	const sure = page.getByRole('alertdialog', { name: 'Remove this hidden area?' });
	await sure.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('hidden-area')).toHaveCount(0);
	await expect(bob.getByTestId('hidden-area')).toHaveCount(0);
	await expect(piece(page, 'Idol')).toBeVisible();
});

test('the host says what everyone can tell of a hand, up to all of it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openTable(page, 'Ann');
	const bob = await comes(browser, testInfo, code, 'Bob');
	await expect(bob).toHaveURL(new RegExp(`/open-table#${code}$`));
	await add(page, 'Idol');
	await (await choose(page, 'Idol')).getByRole('button', { name: 'To my hand' }).tap();
	await closeSheet(page);
	await expect(bob.getByText('Ann, 1 in hand')).toBeAttached();

	await openTableSession(page);
	const known = page.getByTestId('hands-known');
	const set = async (level: string) => {
		await known.tap();
		await page.getByRole('option', { name: level, exact: true }).tap();
	};
	await set('Nothing');
	await expect(bob.getByText('Ann, 1 in hand')).toHaveCount(0);

	// Turned down, what stood before stands.
	const sure = page.getByRole('alertdialog', { name: 'Open all hands?' });
	await set('Everything');
	await sure.getByRole('button', { name: 'Cancel' }).tap();
	await expect(known).toContainText('Nothing');
	await set('Everything');
	await sure.getByRole('button', { name: 'Confirm' }).tap();
	await expect(known).toContainText('Everything');
	await expectAccessible(page);

	await bob.getByRole('button', { name: "Look at Ann's hand, 1 in it" }).tap();
	const hand = bob.getByTestId('open-hand');
	await expect(hand.getByRole('button', { name: 'Idol' })).toBeVisible();
	await expectAccessible(bob);
	await hand.getByRole('button', { name: 'Idol' }).tap();
	await expect(bob.getByRole('dialog', { name: /Idol/ })).toBeVisible();
});
