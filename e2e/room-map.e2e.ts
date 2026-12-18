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

test('New game starts in the last room, or with none when Room map is off', async ({ page }) => {
	// Trevor, 2026-12-18: "keep seats can interact with setting up a room". With no room
	// arranged yet, Room map is off and can't be turned on.
	await page.goto('/new');
	const roomMap = page.getByRole('checkbox', { name: 'Room map' });
	await expect(roomMap).toBeDisabled();
	await expect(roomMap).not.toBeChecked();

	await startGame(page);
	await enterSeating(page);
	const tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add blocker' }).tap();
	await expect(blockers(page)).toHaveCount(1);
	await leaveSeating(page);

	// The room is offered, on; turned off, the next game starts with no room map.
	await page.goto('/new');
	await expect(roomMap).toBeEnabled();
	await expect(roomMap).toBeChecked();
	// The page's own switch, not the menu's Room map page under Create.
	await page.getByRole('main').getByText('Room map', { exact: true }).tap();
	await expect(roomMap).not.toBeChecked();
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(blockers(page)).toHaveCount(0);
});

// Trevor, 2026-12-18: "you should be able to create a game space without going inside of a
// game", "probably under creation".
test('the Room map page under Create sets where seats sit and draws blockers at exact angles', async ({
	page
}, testInfo) => {
	await page.goto('/room-map');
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
	await editor.getByRole('textbox', { name: 'Name' }).fill('Black couch');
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
	await editor.getByRole('textbox', { name: 'Name' }).fill('Counter');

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
