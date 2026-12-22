import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { enterSeating, leaveSeating, seatingTools } from './seating.ts';

// Trevor, 2026-12-17: "mapping a room, so you can designate a space as a couch for example, or
// a chair ... so that the grim is more reflective of the game space" (plan M105). 2026-12-18:
// "each is just a pre-set seat on a location, or a blocker like a table", with custom shapes
// at exact angles ("make sure that people can get actual right angles 30, 45, degrees").

async function startGame(page: Page) {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

/**
 * The room map tools: in the pane's Seats beside the board, or on a phone the sheet that
 * Seating's bar opens.
 */
async function roomMapTools(page: Page): Promise<Locator> {
	const inPane = seatingTools(page).getByTestId('room-map-tools');
	if (await inPane.count()) return inPane;
	await seatingTools(page).getByRole('button', { name: 'Room map' }).tap();
	return page.getByRole('dialog', { name: 'Room map' }).getByTestId('room-map-tools');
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
	await enterSeating(page);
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
	// A phone's Room map sheet closes over the board.
	if (await page.getByRole('dialog', { name: 'Room map' }).isVisible())
		await page.keyboard.press('Escape');

	// Out of Seating the room is drawn but not a control.
	await leaveSeating(page);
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
	await enterSeating(page);
	await blockers(page).tap();
	tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Remove from the room map' }).tap();
	await expect(blockers(page)).toHaveCount(0);
	await startGame(page);
	await expect(blockers(page)).toHaveCount(0);
});

/** Picks `name` in New game's Room drop-down, open on the page. */
async function pickRoom(page: Page, name: string) {
	await page.getByRole('main').getByRole('combobox', { name: 'Room', exact: true }).tap();
	await page.getByRole('option', { name }).tap();
}

/** Creates the game New game is set up for, and opens its board. */
async function createGame(page: Page) {
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

test('a room arranged in a game is offered in New game, which can start with None', async ({
	page
}) => {
	// With no room built yet, Room is None and can't be opened.
	await page.goto('/new');
	const room = page.getByRole('main').getByRole('combobox', { name: 'Room', exact: true });
	await expect(room).toBeDisabled();
	await expect(room).toContainText('None');

	await startGame(page);
	await enterSeating(page);
	const tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add blocker' }).tap();
	await expect(blockers(page)).toHaveCount(1);
	await leaveSeating(page);

	// The game's map became a room, offered first; None starts the next game without it.
	await page.goto('/new');
	await expect(room).toBeEnabled();
	await expect(room).toContainText('Room 1');
	await pickRoom(page, 'None');
	await expect(room).toContainText('None');
	await createGame(page);
	await expect(blockers(page)).toHaveCount(0);
	// None stays picked for the next one.
	await page.goto('/new');
	await expect(room).toBeEnabled();
	await expect(room).toContainText('None');
});

// Trevor, 2026-12-19: "room map needs to allow building and configuring multiple rooms", with
// the Rooms page of cards he picked (option B).
test('Rooms holds several rooms, each with its own name, seats and map, and New game picks one', async ({
	page
}, testInfo) => {
	await page.goto('/room-map');
	const cards = page.getByTestId('room-card');
	await expect(cards).toHaveCount(0);

	// The first room: named, for 10 seats, with a seat spot.
	await page.getByRole('button', { name: 'New room' }).tap();
	const editor = page.getByTestId('room-map-editor');
	await expect(page.getByRole('heading', { level: 1, name: 'Room 1' })).toBeVisible();
	await editor.getByRole('textbox', { name: 'Room name' }).fill('Living room');
	await expect(page.getByRole('heading', { level: 1, name: 'Living room' })).toBeVisible();
	await editor.getByRole('combobox', { name: 'Seats' }).tap();
	await page.getByRole('option', { name: '10', exact: true }).tap();
	await expect(editor.getByTestId('seat')).toHaveCount(10);
	await editor.getByRole('button', { name: 'Add a seat spot' }).tap();

	// Back to Rooms by the byline: its card counts what it has.
	const crumb = page.getByRole('main').getByRole('link', { name: 'Rooms' });
	await crumb.tap();
	await expect(cards).toHaveCount(1);
	await expect(cards.first()).toContainText('Living room');
	await expect(cards.first()).toContainText('1 seat spot · 0 blockers');

	// A second room, with a blocker and its own 8 seats.
	await page.getByRole('button', { name: 'New room' }).tap();
	await editor.getByRole('textbox', { name: 'Room name' }).fill('Pub back room');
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
	await page.getByRole('button', { name: 'Duplicate room' }).tap();
	await expect(page.getByRole('heading', { level: 1, name: 'Living room copy' })).toBeVisible();
	await expect(editor.getByTestId('seat')).toHaveCount(10);
	await page.getByRole('button', { name: 'Delete room' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(cards).toHaveCount(2);
	await expect(cards.first()).toContainText('Living room');

	// New game offers the first room built; the other one is picked for this game.
	await page.goto('/new');
	const room = page.getByRole('main').getByRole('combobox', { name: 'Room', exact: true });
	await expect(room).toContainText('Living room');
	await pickRoom(page, 'Pub back room');
	await createGame(page);
	await expect(blockers(page)).toHaveCount(1);

	// Changing the map in the game changes that room only.
	await enterSeating(page);
	const tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add blocker' }).tap();
	await expect(blockers(page)).toHaveCount(2);
	await page.goto('/room-map');
	await expect(cards).toHaveCount(2);
	await expect(cards.first()).toContainText('1 seat spot · 0 blockers');
	await expect(cards.nth(1)).toContainText('2 blockers');
});

// Trevor, 2026-12-18: "you should be able to create a game space without going inside of a
// game", "probably under creation".
test('a room built under Create sets where seats sit and draws blockers at exact angles', async ({
	page
}, testInfo) => {
	await page.goto('/room-map');
	await page.getByRole('button', { name: 'New room' }).tap();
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
