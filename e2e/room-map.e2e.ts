import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseScript, toBoard, openGameTab } from './new-game.ts';
import { openPane, paneIsSheet } from './players.ts';
import { pageAction } from './page-actions.ts';

// Trevor, 2026-12-17: "mapping a room, so you can designate a space as a couch for example, or
// a chair ... so that the grim is more reflective of the game space" (plan M105). 2026-12-18:
// "each is just a pre-set seat on a location, or a blocker like a table", with custom shapes
// at exact angles ("make sure that people can get actual right angles 30, 45, degrees").

async function startGame(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

/**
 * The room map's tools, from Seats' Room map (Trevor, 2026-12-28: "room map should be
 * integrated with seating section, not session"): in the pane beside the board, or on a phone a sheet, which its top bar opens again.
 */
async function roomMapTools(page: Page): Promise<Locator> {
	const tools = page.getByTestId('room-map-tools').filter({ visible: true });
	if (await tools.count()) return tools;
	const bar = page.locator('[role="toolbar"][aria-label="Binder"].seating');
	if (await bar.count()) await bar.getByRole('button', { name: 'Space map' }).tap();
	else {
		const seats = (await openPane(page, 'Seats')).getByTestId('pane-seats');
		// Open by itself for a game round a table.
		await seats.getByRole('button', { name: /^(Edit map|Set up your space)$/ }).tap();
	}
	await expect(tools).toBeVisible();
	return tools;
}

/** A phone's Room map sheet closes over the board, so the board can be used. */
async function closeMapSheet(page: Page) {
	const sheet = page.getByRole('dialog', { name: 'Space map' });
	if (await sheet.isVisible()) await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

/** Done with the room map: the pane's Seats beside the board, a phone's top bar. */
async function leaveRoomMap(page: Page) {
	await closeMapSheet(page);
	const tools = (await paneIsSheet(page))
		? page.getByRole('toolbar', { name: 'Binder' })
		: page.getByTestId('pane-seats');
	await tools.getByRole('button', { name: 'Done' }).tap();
}

async function centre(locator: Locator) {
	const b = (await locator.boundingBox())!;
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

type Point = { x: number; y: number };

async function drag(page: Page, from: Locator | Point, to: Point) {
	const start = 'x' in from ? from : await centre(from);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(start.x + 10, start.y + 10, { steps: 3 });
	await page.mouse.move(to.x, to.y, { steps: 8 });
	await page.mouse.up();
}

const seat = (page: Page, n: number) =>
	page.locator(`[data-testid="seat"][aria-label^="Seat ${n}:"]`);

/** Where `locator` is on the board, in % of the board. */
async function onBoard(page: Page, locator: Locator, board = page.locator('.board').first()) {
	const b = (await board.boundingBox())!;
	const c = await centre(locator);
	return { x: ((c.x - b.x) / b.width) * 100, y: ((c.y - b.y) / b.height) * 100 };
}

const blockers = (page: Page) => page.getByTestId('room-map').locator('[data-blocker]');

test('a seat spot and a blocker stay in the room, and seat 1 sits on its spot in the next game', async ({
	page
}) => {
	await startGame(page);
	let tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add a seat spot' }).tap();

	// Seat 1 is the first seat with no spot: it sits on the new spot, mid board.
	const board = (await page.locator('.board').first().boundingBox())!;
	await expect.poll(async () => (await onBoard(page, seat(page, 1))).x).toBeCloseTo(50, 0);

	// Dragging the seat moves its spot.
	const from = await centre(seat(page, 1));
	await drag(page, seat(page, 1), {
		x: from.x - board.width * 0.15,
		y: from.y + board.height * 0.2
	});
	const spotAt = await onBoard(page, seat(page, 1));
	expect(spotAt.x).toBeLessThan(42);

	// A blocker, stretched by a corner and turned to an exact right angle.
	tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add blocker' }).tap();
	await expect(blockers(page)).toHaveCount(1);
	const table = blockers(page);
	const before = (await table.boundingBox())!;
	const handle = page.getByTestId('stretch').nth(2);
	const h = await centre(handle);
	await drag(page, h, { x: h.x + board.width * 0.08, y: h.y + 4 });
	await expect
		.poll(async () => (await table.boundingBox())!.width)
		.toBeGreaterThan(before.width + 10);
	tools = await roomMapTools(page);
	await tools.getByRole('combobox', { name: 'Angle' }).tap();
	await page.getByRole('option', { name: '90°' }).tap();
	await expect(table).toHaveAttribute('style', /rotate: 90deg/);

	// Done, the room is drawn but not a control.
	await leaveRoomMap(page);
	await expect(blockers(page)).toHaveCount(1);
	await expect(page.getByTestId('room-map').getByRole('button')).toHaveCount(0);

	// The room stays for a reload and for the next game, players kept or not: seat 1 is
	// back on its spot.
	await page.reload();
	await expect(blockers(page)).toHaveCount(1);
	await startGame(page);
	await expect(blockers(page)).toHaveCount(1);
	const again = await onBoard(page, seat(page, 1));
	expect(Math.abs(again.x - spotAt.x)).toBeLessThan(2);
	expect(Math.abs(again.y - spotAt.y)).toBeLessThan(2);

	// Removed, the next game starts with none.
	await roomMapTools(page);
	await closeMapSheet(page);
	await blockers(page).tap();
	tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Remove from the space map' }).tap();
	await expect(blockers(page)).toHaveCount(0);
	await startGame(page);
	await expect(blockers(page)).toHaveCount(0);
});

/** Picks `name` in New game's Room drop-down, open on the page. */
async function pickRoom(page: Page, name: string) {
	await openGameTab(page, 'Settings');
	await page.getByRole('main').getByRole('combobox', { name: 'Space', exact: true }).tap();
	await page.getByRole('option', { name }).tap();
}

/** Creates the game New game is set up for, and opens its board. */
async function createGame(page: Page) {
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

test('a room arranged in a game is offered in New game, which can start with None', async ({
	page
}) => {
	// With no room built yet, Room is None and can't be opened.
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	const room = page.getByRole('main').getByRole('combobox', { name: 'Space', exact: true });
	await expect(room).toBeDisabled();
	await expect(room).toContainText('None');

	await startGame(page);
	const tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add blocker' }).tap();
	await expect(blockers(page)).toHaveCount(1);
	await leaveRoomMap(page);

	// The game's map became a room, offered first; None starts the next game without it.
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	await expect(room).toBeEnabled();
	await expect(room).toContainText('Space 1');
	await pickRoom(page, 'None');
	await expect(room).toContainText('None');
	await createGame(page);
	await expect(blockers(page)).toHaveCount(0);
	// None stays picked for the next one.
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	await expect(room).toBeEnabled();
	await expect(room).toContainText('None');
});

// Trevor, 2026-12-23: "room map needs better showcasing", with a picture; in Seats since
// 2026-12-28 ("integrated with seating section, not session"): the room as it is, open by itself round a table, with the room the game is played in.
test('Seats shows the room’s picture, and moves the game to another room', async ({ page }) => {
	await page.goto('/spaces');
	const editor = page.getByTestId('room-map-editor');
	for (const name of ['Living room', 'Pub back room']) {
		await page.getByRole('button', { name: 'Empty space' }).tap();
		await editor.getByRole('textbox', { name: 'Space name' }).fill(name);
		await editor.getByRole('button', { name: 'Add blocker' }).tap();
		if (name === 'Pub back room') await editor.getByRole('button', { name: 'Add blocker' }).tap();
		await page.getByRole('main').getByRole('link', { name: 'Spaces' }).tap();
	}

	// New game draws the room it will start in.
	await page.goto('/new-game');
	const drawn = page.getByRole('main').getByTestId('room-preview').locator('.blocker');
	await expect(drawn).toHaveCount(1);
	await pickRoom(page, 'Pub back room');
	await expect(drawn).toHaveCount(2);
	await pickRoom(page, 'Living room');
	await createGame(page);

	// Open already, with a disc for each seat.
	const map = (await openPane(page, 'Seats')).getByTestId('pane-room-map');
	await expect(map.getByTestId('room-preview')).toBeVisible();
	await expect(map.locator('.blocker')).toHaveCount(1);
	await expect(map.locator('.seat')).toHaveCount(await page.getByTestId('seat').count());
	await map.getByRole('combobox', { name: 'Space' }).tap();
	await page.getByRole('option', { name: 'Pub back room' }).tap();
	await expect(map.locator('.blocker')).toHaveCount(2);
	await expect(blockers(page)).toHaveCount(2);
	await map.getByRole('combobox', { name: 'Space' }).tap();
	await page.getByRole('option', { name: 'None' }).tap();
	await expect(blockers(page)).toHaveCount(0);
});

// Trevor, 2026-12-19: "room map needs to allow building and configuring multiple rooms", with
// the Rooms page of cards he picked (option B).
test('Spaces holds several rooms, each with its own name, seats and map, and New game picks one', async ({
	page
}, testInfo) => {
	await page.goto('/spaces');
	const cards = page.getByTestId('room-card');
	await expect(cards).toHaveCount(0);

	// The first room: named, for 10 seats, with a seat spot.
	await page.getByRole('button', { name: 'Empty space' }).tap();
	const editor = page.getByTestId('room-map-editor');
	await expect(page.getByRole('heading', { level: 1, name: 'Space 1' })).toBeVisible();
	await editor.getByRole('textbox', { name: 'Space name' }).fill('Living room');
	await expect(page.getByRole('heading', { level: 1, name: 'Living room' })).toBeVisible();
	await editor.getByRole('button', { name: '10 players' }).tap();
	await expect(editor.getByTestId('seat')).toHaveCount(10);
	await editor.getByRole('button', { name: 'Add a seat spot' }).tap();

	// Back to Rooms by the bar's path: its card counts what it has.
	const crumb = page.getByRole('main').getByRole('link', { name: 'Spaces' });
	await crumb.tap();
	await expect(cards).toHaveCount(1);
	await expect(cards.first()).toContainText('Living room');
	await expect(cards.first()).toContainText('1 seat spot · 0 blockers');

	// A second room, with a blocker and its own 8 seats.
	await page.getByRole('button', { name: 'Empty space' }).tap();
	await editor.getByRole('textbox', { name: 'Space name' }).fill('Pub back room');
	await expect(editor.getByTestId('seat')).toHaveCount(8);
	await editor.getByRole('button', { name: 'Add blocker' }).tap();
	await crumb.tap();
	await expect(cards).toHaveCount(2);
	await expect(cards.nth(1)).toContainText('0 seat spots · 1 blocker');
	// The cards fit the page's width.
	const wide = await page.getByTestId('rooms').evaluate((e) => e.scrollWidth - e.clientWidth);
	expect(wide).toBeLessThanOrEqual(1);
	await page.screenshot({ path: `test-results/rooms-${testInfo.project.name}.png` });

	// Each room keeps its own settings through a reload.
	await cards.first().tap();
	await expect(page.getByRole('heading', { level: 1, name: 'Living room' })).toBeVisible();
	await page.reload();
	await expect(editor.getByTestId('seat')).toHaveCount(10);
	await expect(editor.locator('[data-blocker]')).toHaveCount(0);

	// A copy is a room of its own; deleting it leaves the first.
	await page.getByRole('button', { name: 'Duplicate space' }).tap();
	await expect(page.getByRole('heading', { level: 1, name: 'Living room copy' })).toBeVisible();
	await expect(editor.getByTestId('seat')).toHaveCount(10);
	await (await pageAction(page, 'Delete space')).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(cards).toHaveCount(2);
	await expect(cards.first()).toContainText('Living room');

	// New game offers the first room built; the other one is picked for this game.
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	const room = page.getByRole('main').getByRole('combobox', { name: 'Space', exact: true });
	await expect(room).toContainText('Living room');
	await pickRoom(page, 'Pub back room');
	await createGame(page);
	await expect(blockers(page)).toHaveCount(1);

	// Changing the map in the game changes that room only.
	const tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add blocker' }).tap();
	await expect(blockers(page)).toHaveCount(2);
	await page.goto('/spaces');
	await expect(cards).toHaveCount(2);
	await expect(cards.first()).toContainText('1 seat spot · 0 blockers');
	await expect(cards.nth(1)).toContainText('2 blockers');
});

// Trevor, 2026-12-18: "you should be able to create a game space without going inside of a
// game", "probably under creation".
test('a room built under Create sets where seats sit and draws blockers at exact angles', async ({
	page
}, testInfo) => {
	await page.goto('/spaces');
	await page.getByRole('button', { name: 'Empty space' }).tap();
	const editor = page.getByTestId('room-map-editor');
	const board = editor.locator('.board');
	await expect(editor.getByTestId('seat')).toHaveCount(8);
	const box = (await board.boundingBox())!;
	const at = (x: number, y: number) => ({
		x: box.x + (box.width * x) / 100,
		y: box.y + (box.height * y) / 100
	});

	// Seat 3 dragged left of the middle, clear of the other seats: its spot is there, named
	// as a group.
	await drag(page, editor.getByRole('button', { name: 'Seat 3' }), at(35, 42));
	const spot = await onBoard(page, editor.getByRole('button', { name: 'Seat 3' }), board);
	expect(Math.abs(spot.x - 35)).toBeLessThan(2);
	await editor.getByRole('textbox', { name: /^Name/ }).fill('Black couch');
	await expect(editor.getByTestId('spot-group')).toHaveText('Black couch');

	// Draw: four corners, a little off square, then the first again to close it.
	await editor.getByRole('button', { name: 'Draw a blocker' }).tap();
	const surface = editor.getByTestId('draw-surface');
	for (const [x, y] of [
		[55, 55],
		[80, 56],
		[81, 80],
		[56, 79]
	])
		await surface.tap({ position: { x: (box.width * x) / 100, y: (box.height * y) / 100 } });
	await surface.tap({ position: { x: (box.width * 55) / 100, y: (box.height * 55) / 100 } });
	const drawn = editor.locator('[data-blocker="drawn"]');
	await expect(drawn).toHaveCount(1);
	// Each edge snapped to a right angle: the corners line up.
	const corners = await editor.getByTestId('corner').evaluateAll((els) =>
		els.map((e) => {
			const r = e.getBoundingClientRect();
			return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
		})
	);
	expect(corners).toHaveLength(4);
	expect(Math.abs(corners[0].y - corners[1].y)).toBeLessThan(1);
	expect(Math.abs(corners[1].x - corners[2].x)).toBeLessThan(1);
	expect(Math.abs(corners[2].y - corners[3].y)).toBeLessThan(1);
	expect(Math.abs(corners[3].x - corners[0].x)).toBeLessThan(1);
	await editor.getByRole('textbox', { name: /^Name/ }).fill('Counter');

	await page.screenshot({ path: `test-results/room-map-page-${testInfo.project.name}.png` });
	if (testInfo.project.name === 'tablet') {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.screenshot({ path: 'test-results/room-map-page-laptop.png' });
	}

	// Kept on this device, and the next game starts in the room with seat 3 on its spot.
	await page.reload();
	await expect(page.locator('[data-blocker="drawn"]')).toHaveCount(1);
	await startGame(page);
	await expect(page.locator('[data-blocker="drawn"]')).toHaveCount(1);
	await expect(page.getByTestId('spot-group')).toHaveText('Black couch');
	const inGame = await onBoard(page, seat(page, 3));
	expect(Math.abs(inGame.x - 35)).toBeLessThan(2);
});

// Trevor, 2026-12-25: "create some templates for rooms to make it easier to understand and use",
// with the layouts "On the Rooms page itself" (option B).
test('a room from a ready-made layout fits each number of players until something is moved', async ({
	page
}, testInfo) => {
	await page.goto('/spaces');
	const layouts = page.getByTestId('room-layouts');
	const long = layouts.getByRole('button', { name: 'Long table' });
	await expect(layouts.getByRole('button')).toHaveCount(8);
	await expect(long.locator('.seat')).toHaveCount(8);
	const wide = await layouts.evaluate((e) => e.scrollWidth - e.clientWidth);
	expect(wide).toBeLessThanOrEqual(1);
	await page.screenshot({ path: `test-results/room-layouts-${testInfo.project.name}.png` });

	// Every layout is drawn for the number of seats chosen, and its room starts with them.
	await page.getByRole('main').getByRole('combobox', { name: 'Seats' }).tap();
	await page.getByRole('option', { name: '12', exact: true }).tap();
	await expect(long.locator('.seat')).toHaveCount(12);
	await long.tap();
	await expect(page.getByRole('heading', { level: 1, name: 'Long table' })).toBeVisible();
	const editor = page.getByTestId('room-map-editor');
	const spots = async () => {
		const board = editor.locator('.board');
		const seats = editor.getByTestId('seat');
		return Promise.all((await seats.all()).map((s) => onBoard(page, s, board)));
	};
	await expect(editor.getByTestId('seat')).toHaveCount(12);
	await expect(editor.locator('[data-blocker]')).toHaveCount(1);

	// Another number lays the table out again.
	const twelve = await spots();
	const seats = async (n: number) => {
		await editor.getByRole('button', { name: `${n} players`, exact: true }).tap();
		await expect(editor.getByTestId('seat')).toHaveCount(n);
	};
	await seats(6);
	const six = await spots();
	expect(Math.hypot(six[0].x - twelve[0].x, six[0].y - twelve[0].y)).toBeGreaterThan(3);

	// A game started in it has everyone at the table, however many play.
	await startGame(page);
	await expect(blockers(page)).toHaveCount(1);
	await expect(page.getByTestId('room-map')).toContainText('Table');

	// Something moved stays where it was put, and the room grows from there.
	await page.goto('/spaces');
	await page.getByTestId('room-card').tap();
	await expect(editor.getByTestId('seat')).toHaveCount(6);
	const seatTo = async (n: number, x: number, y: number) => {
		// A phone may have scrolled down to the tools.
		await editor.locator('.board').scrollIntoViewIfNeeded();
		const box = (await editor.locator('.board').boundingBox())!;
		await drag(page, editor.getByRole('button', { name: `Seat ${n}`, exact: true }), {
			x: box.x + (box.width * x) / 100,
			y: box.y + (box.height * y) / 100
		});
	};
	const near = async (x: number, y: number) =>
		(await spots()).filter((at) => Math.hypot(at.x - x, at.y - y) < 2).length;
	await seatTo(1, 20, 20);
	expect(await near(20, 20)).toBe(1);
	await seats(8);
	expect(await near(20, 20)).toBe(1);
	await expect(editor.getByTestId('room-counts').getByRole('button')).toHaveCount(16);

	// Each number arranged on its own: what moves for 8 stays with 8.
	const reset = editor.getByRole('button', { name: /^Reset for/ });
	await expect(reset).toBeDisabled();
	await editor.getByRole('combobox', { name: 'When more or fewer people play' }).tap();
	await page.getByRole('option', { name: 'Arrange each number' }).tap();
	await seatTo(1, 32, 12);
	expect(await near(32, 12)).toBe(1);
	await expect(editor.getByRole('button', { name: '8 players, arranged' })).toBeVisible();
	await page.screenshot({ path: `test-results/room-counts-${testInfo.project.name}.png` });
	if (testInfo.project.name === 'tablet') {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.screenshot({ path: 'test-results/room-counts-laptop.png' });
		await page.setViewportSize(testInfo.project.use.viewport!);
	}
	await editor.getByRole('button', { name: '6 players, arranged' }).tap();
	expect(await near(32, 12)).toBe(0);
	expect(await near(20, 20)).toBe(1);

	// Kept on this device. Reset has 8 follow the closest number again.
	await page.reload();
	await editor.getByRole('button', { name: '8 players, arranged' }).tap();
	expect(await near(32, 12)).toBe(1);
	await reset.tap();
	await expect(editor.getByRole('button', { name: '8 players', exact: true })).toBeVisible();
	expect(await near(32, 12)).toBe(0);
	expect(await near(20, 20)).toBe(1);
});

// Trevor, 2026-12-25: "allow editing rooms on the spot (for example, a chair of couch is moved
// for some purpose mid-game)", option A: "Hold it and drag it on the board".
test('a couch or a table held on the board is dragged, in this game only unless saved', async ({
	page
}) => {
	await page.goto('/spaces');
	await page.getByTestId('room-layouts').getByRole('button', { name: 'Living room' }).tap();
	await expect(page.getByTestId('room-map-editor')).toBeVisible();
	await startGame(page);

	const bar = page.getByTestId('room-moved');
	const couch = page.getByTestId('spot-group').filter({ hasText: 'Couch' });
	const table = blockers(page).first();
	const board = (await page.locator('.board').first().boundingBox())!;
	/** Holds `thing`, then drags it `x` and `y` % of the board. */
	const holdAndDrag = async (thing: Locator, x: number, y: number) => {
		const from = await centre(thing);
		const to = { x: from.x + (board.width * x) / 100, y: from.y + (board.height * y) / 100 };
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.waitForTimeout(700); // The hold itself: 500 ms.
		await page.mouse.move(to.x, to.y, { steps: 8 });
		await page.mouse.up();
	};
	const places = async () => ({
		one: await onBoard(page, seat(page, 1)),
		two: await onBoard(page, seat(page, 2)),
		last: await onBoard(page, page.getByTestId('seat').last()),
		table: await onBoard(page, table)
	});
	const before = await places();

	// A press that moves at once is not a hold: nothing moves.
	await drag(page, couch, { x: board.x + board.width / 2, y: board.y + board.height / 2 });
	expect((await places()).one.x).toBeCloseTo(before.one.x, 0);
	await expect(bar).toHaveCount(0);

	// The couch moves with everyone on it, and nobody else.
	await holdAndDrag(couch, -8, 8);
	await expect(bar).toContainText('You moved the Couch, in this game only');
	const moved = await places();
	expect(moved.one.x - before.one.x).toBeLessThan(-4);
	expect(moved.two.x - before.two.x).toBeCloseTo(moved.one.x - before.one.x, 0);
	expect(moved.last.x).toBeCloseTo(before.last.x, 0);
	expect(moved.table.x).toBeCloseTo(before.table.x, 0);

	// So does the table. Undo takes back one move at a time.
	await holdAndDrag(table, 6, 0);
	await expect(bar).toContainText('You moved the Coffee table');
	expect((await places()).table.x - before.table.x).toBeGreaterThan(3);
	await bar.getByRole('button', { name: 'Undo' }).tap();
	expect((await places()).table.x).toBeCloseTo(before.table.x, 0);
	await expect(bar).toContainText('You moved the Couch');

	// Done keeps it for this game: the next one starts with the room as it was.
	await bar.getByRole('button', { name: 'Done' }).tap();
	await expect(bar).toHaveCount(0);
	expect((await places()).one.x).toBeCloseTo(moved.one.x, 0);
	await startGame(page);
	expect((await places()).one.x).toBeCloseTo(before.one.x, 0);

	// One chair on its own, with whoever sits there.
	await holdAndDrag(page.getByTestId('seat').last(), 0, 6);
	await expect(bar).toContainText('You moved');
	await expect(bar).toContainText('Seat 8');
	await bar.getByRole('button', { name: 'Undo' }).tap();
	await expect(bar).toHaveCount(0);

	// Saved to the room, the next game starts with it moved.
	await holdAndDrag(couch, -8, 8);
	await bar.getByRole('button', { name: 'Save to space' }).tap();
	await expect(page.getByText('Saved to Living room')).toBeVisible();
	await expect(bar).toHaveCount(0);
	await startGame(page);
	expect((await places()).one.x).toBeCloseTo(moved.one.x, 0);
});
