import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { nameSeat } from './seat-name.ts';
import { enterSeating, leaveSeating, seatingTools } from './seating.ts';

// Trevor, 2026-12-17: "mapping a room, so you can designate a space as a couch for example, or
// a chair ... so that the grim is more reflective of the game space". He picked A, furniture
// drawn under the seats (2026-12-18, plan M105).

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

test('a couch on the room map seats players, moves them with it and stays for the next game', async ({
	page
}) => {
	await startGame(page);
	await enterSeating(page);
	const tools = await roomMapTools(page);
	await tools.getByRole('button', { name: 'Add couch' }).tap();

	const map = page.getByTestId('room-map');
	const couch = map.locator('[data-piece]');
	await expect(couch).toHaveCount(1);
	await expect(couch).toHaveAttribute('aria-pressed', 'true');

	// A seat dropped on the couch sits in its middle place.
	await drag(page, seat(page, 1), await centre(couch));
	const sat = await centre(seat(page, 1));
	const onCouch = await centre(couch);
	expect(Math.abs(sat.x - onCouch.x)).toBeLessThan(8);

	// The couch moves, held by its arm (the player covers its middle), and the player on it
	// moves too.
	const board = (await page.locator('.board').boundingBox())!;
	const couchBox = (await couch.boundingBox())!;
	const arm = { x: couchBox.x + couchBox.width * 0.03, y: couchBox.y + couchBox.height / 2 };
	await drag(page, arm, { x: arm.x - board.width * 0.1, y: arm.y + board.height * 0.2 });
	await expect
		.poll(async () => (await centre(couch)).x)
		.toBeLessThan(onCouch.x - board.width * 0.05);
	const moved = await centre(seat(page, 1));
	expect(moved.y).toBeGreaterThan(sat.y + board.height * 0.1);
	expect(Math.abs(moved.x - (await centre(couch)).x)).toBeLessThan(8);

	// Out of Seating the couch is drawn but not a control.
	await leaveSeating(page);
	await expect(couch).toHaveCount(1);
	await expect(map.getByRole('button')).toHaveCount(0);
	await nameSeat(page, 1, 'Ana');

	// The room stays for a reload, and for the next game: New game keeps the seats, so Ana is
	// back on the couch.
	await page.reload();
	await expect(page.getByTestId('room-map').locator('[data-piece]')).toHaveCount(1);
	await startGame(page);
	const next = page.getByTestId('room-map').locator('[data-piece]');
	await expect(next).toHaveCount(1);
	const nextBox = (await next.boundingBox())!;
	const ana = await centre(seat(page, 1));
	expect(Math.abs(ana.x - (nextBox.x + nextBox.width / 2))).toBeLessThan(8);
	expect(ana.y).toBeGreaterThan(nextBox.y);
	expect(ana.y).toBeLessThan(nextBox.y + nextBox.height);

	// Removed, the next game starts with none.
	await enterSeating(page);
	const box = (await next.boundingBox())!;
	// By its arm: Ana covers its middle.
	await next.tap({ position: { x: box.width * 0.03, y: box.height / 2 } });
	const again = await roomMapTools(page);
	await again.getByRole('button', { name: 'Remove from the room map' }).tap();
	await expect(page.getByTestId('room-map').locator('[data-piece]')).toHaveCount(0);
	await startGame(page);
	await expect(page.getByTestId('room-map').locator('[data-piece]')).toHaveCount(0);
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
	await tools.getByRole('button', { name: 'Add couch' }).tap();
	await expect(page.getByTestId('room-map').locator('[data-piece]')).toHaveCount(1);
	await leaveSeating(page);

	// The room is offered, on; turned off, the next game starts with no furniture.
	await page.goto('/new');
	await expect(roomMap).toBeEnabled();
	await expect(roomMap).toBeChecked();
	// The page's own switch, not the menu's Room map page under Create.
	await page.getByRole('main').getByText('Room map', { exact: true }).tap();
	await expect(roomMap).not.toBeChecked();
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('room-map').locator('[data-piece]')).toHaveCount(0);
});

// Trevor, 2026-12-18: "you should be able to create a game space without going inside of a
// game", "probably under creation".
test('the Room map page under Create lays out the room a new game starts in', async ({
	page
}, testInfo) => {
	await page.goto('/room-map');
	const editor = page.getByTestId('room-map-editor');
	await expect(editor.getByTestId('seat')).toHaveCount(8);
	await editor.getByRole('button', { name: 'Add armchair' }).tap();
	const chair = editor.getByTestId('room-map').locator('[data-piece]');
	await expect(chair).toHaveCount(1);
	await drag(page, editor.getByRole('button', { name: 'Seat 3' }), await centre(chair));
	expect(
		Math.abs(
			(await centre(editor.getByRole('button', { name: 'Seat 3' }))).x - (await centre(chair)).x
		)
	).toBeLessThan(8);
	await page.screenshot({ path: `test-results/room-map-page-${testInfo.project.name}.png` });
	if (testInfo.project.name === 'tablet') {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.screenshot({ path: 'test-results/room-map-page-laptop.png' });
	}

	// Kept on this device, and the next game starts with the armchair.
	await page.reload();
	await expect(page.getByTestId('room-map').locator('[data-piece]')).toHaveCount(1);
	await startGame(page);
	await expect(page.getByTestId('room-map').locator('[data-piece]')).toHaveCount(1);
});
