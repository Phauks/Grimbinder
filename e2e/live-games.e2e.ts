import { expect, test, type Page } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { toBoard, chooseScript } from './new-game.ts';
import { theMenu } from './shell.ts';
import { openPane, paneButton } from './players.ts';
import { crampedTables } from './tables.ts';

// Live games (plan J31, Trevor 2026-10-26): "admin should have new area that allows admin to view
// all active games ... the admin would be invisible to the storyteller and players. they cannot
// influence the game".

async function openRoom(page: Page) {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	return (await page.getByTestId('share-code').textContent())!;
}

test('an admin lists the open rooms and watches one read-only, and the room says so', async ({
	page,
	browser
}, testInfo) => {
	// A room, a player phone and the admin's watching board, with no single slow step: on CI's
	// tablet project it takes 22-29 s of its 30 s, and timed out on beta's run 50129341733.
	test.slow();
	const shown = await openRoom(page);
	const code = shown.replace(/\s/g, '');

	const adminContext = await browser.newContext({ ...testInfo.project.use });
	const admin = await adminContext.newPage();
	// Signed out, the list and the room are not there at all.
	expect((await admin.request.get('/api/admin/games')).status()).toBe(404);
	await admin.goto('/live-games');
	await expect(admin.getByText('Only admin accounts see live games.')).toBeVisible();

	await signIn(admin, listedAdmin(testInfo, 3));
	// Only admins have it, in the menu's Admin group.
	await (await theMenu(admin)).getByRole('link', { name: 'Live games' }).tap();
	await expect(admin).toHaveURL(/\/live-games$/);
	const row = admin.getByTestId('live-games').locator('tr', { hasText: shown });
	await expect(row).toContainText('Trouble Brewing');
	await row.getByRole('button', { name: 'Trouble Brewing' }).tap();
	await expect(admin).toHaveURL(new RegExp(`/live-games/${code}$`));

	// The whole grimoire, view-only (Trevor, 2026-10-26: "whole grimoire"), with characters.
	const adminSeat = admin.getByRole('button', { name: /^Seat 1:/ });
	await expect(adminSeat).toBeVisible();
	await expect(admin.getByTestId('player-grim')).toHaveCount(0);

	// The admin is not a player: the Storyteller's room counts none.
	await expect(page.getByTestId('status-players')).toHaveText('0 players');

	// Live: what the Storyteller does shows at once.
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	const seat = page.getByRole('button', { name: /^Seat 1:/ });
	await seat.tap();
	await page
		.locator('[data-scope="drawer"][data-part="content"]')
		.getByRole('combobox', { name: 'Status: Alive' })
		.tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	await page.keyboard.press('Escape');
	const label = await seat.getAttribute('aria-label');
	expect(label).toMatch(/dead/i);
	await expect(adminSeat).toHaveAttribute('aria-label', label!);
	// The board says an admin is watching (Trevor, 2026-12-22), and a phone that joins is told too.
	const mark = page.getByTestId('board-admin-watching');
	await expect(mark).toHaveText('An admin is watching');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	const phoneMark = phone.getByTestId('board-admin-watching');
	await expect(phoneMark).toHaveText('An admin is watching');

	// A Fabled stays where the board puts it (Trevor, 2026-10-27: "Admin view allows moving
	// fable and lorics"): only the Storyteller removes it.
	await paneButton(page, 'Session', 'Add rule');
	await page
		.getByRole('dialog', { name: 'Add rule' })
		.getByRole('button', { name: 'Spirit of Ivory', exact: true })
		.tap();
	const fabled = admin
		.getByRole('list', { name: 'Fabled and Loric' })
		.getByRole('button', { name: 'Spirit of Ivory' });
	await fabled.tap();
	const entry = admin.getByRole('dialog', { name: 'Spirit of Ivory' });
	await expect(entry.getByRole('button', { name: 'Remove from the game' })).toBeDisabled();
	await admin.keyboard.press('Escape');

	// History, read-only (Trevor, 2026-10-27: "Admin should have access to history"), in the
	// pane's More as the Storyteller's is (Trevor, 2026-11-18); the Storyteller's own parts are
	// left out (Trevor, 2026-11-15).
	const pane = await openPane(admin, 'History');
	await expect(pane.getByRole('tab', { name: 'Seats', exact: true })).toHaveCount(0);
	await expect(pane.getByRole('button', { name: 'End game' })).toHaveCount(0);
	const history = pane.getByTestId('history');
	await expect(history.getByRole('listitem').filter({ hasText: 'Spirit of Ivory' })).toBeVisible();
	await expect(history.getByRole('button', { name: 'Restore' })).toHaveCount(0);
	await expect(history.getByRole('button', { name: 'Show' }).first()).toBeVisible();
	await adminContext.close();
	// Gone again once the admin leaves.
	await expect(mark).toHaveCount(0);
	await expect(phoneMark).toHaveCount(0);
	await phoneContext.close();
});

// Trevor, 2026-11-16: "now i don't see the storytellers grim, it just shows the ppl in the
// room". A grimoire the admin's app can't show used to hide the board for good, saying nothing.
test('a grimoire Live games cannot show says so, and the next one shows', async ({
	page,
	browser
}, testInfo) => {
	const shown = await openRoom(page);
	const code = shown.replace(/\s/g, '');
	const adminContext = await browser.newContext({ ...testInfo.project.use });
	const admin = await adminContext.newPage();
	await admin.goto('/live-games');
	await signIn(admin, listedAdmin(testInfo, 8));
	// The first grimoire the room passes on arrives broken; the rest as sent.
	let broken = false;
	await admin.routeWebSocket(/\/api\/admin\//, (ws) => {
		const server = ws.connectToServer();
		server.onMessage((raw) => {
			const message = JSON.parse(String(raw)) as { type: string; grimoire?: object };
			if (message.type === 'grimoire' && !broken) {
				broken = true;
				ws.send(JSON.stringify({ ...message, grimoire: { ...message.grimoire, saved: {} } }));
			} else ws.send(raw);
		});
	});
	await admin.goto(`/live-games/${code}`);
	await expect(admin.getByText("The Storyteller's grimoire can't be shown")).toBeVisible();
	await expect(admin.getByTestId('public-town')).toBeVisible();

	// The Storyteller's next change sends it again, and the board shows.
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	await page
		.locator('[data-scope="drawer"][data-part="content"]')
		.getByRole('combobox', { name: 'Status: Alive' })
		.tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	await page.keyboard.press('Escape');
	await expect(admin.getByRole('button', { name: /^Seat 1:.*dead/i })).toBeVisible();
	await expect(admin.getByTestId('public-town')).toHaveCount(0);
	await adminContext.close();
});

// Trevor, 2026-11-12: "verify that it accurately can see live games and previously run games,
// i want better history and usage"; he picked option B, a Game history page beside Live games.
test('Live games tells a finished game from one going on, and Game history keeps it', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const shown = await openRoom(page);
	const board = new URL(page.url()).pathname.replace(/\/room$/, '');

	const adminContext = await browser.newContext({ ...testInfo.project.use });
	const admin = await adminContext.newPage();
	// Signed out, the history is not there at all.
	expect((await admin.request.get('/api/admin/history')).status()).toBe(404);
	await signIn(admin, listedAdmin(testInfo, 5));
	await admin.goto('/live-games');
	let row = admin.getByTestId('live-games').locator('tr', { hasText: shown });
	// The Storyteller's device is connected: a game going on, not a room left open.
	await expect(row).toContainText('Storyteller');
	await expect(row).not.toContainText('Game over');

	await page.goto(board);
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Good won');

	// The list says the game is over and who won, and that the room has run one game.
	await expect(async () => {
		await admin.getByRole('button', { name: 'Refresh' }).tap();
		row = admin.getByTestId('live-games').locator('tr', { hasText: shown });
		await expect(row).toContainText('Game over, good won', { timeout: 2000 });
	}).toPass();
	expect(await crampedTables(admin)).toEqual([]);

	// Game history, in the menu's Admin group, keeps the finished game with no names in it.
	await (await theMenu(admin)).getByRole('link', { name: 'Game history' }).tap();
	await expect(admin).toHaveURL(/\/game-history$/);
	const games = admin.getByTestId('game-history-games');
	const game = games.locator('tr', { hasText: shown });
	await expect(async () => {
		await admin.getByRole('button', { name: 'Refresh' }).tap();
		await expect(game).toContainText('Trouble Brewing', { timeout: 2000 });
	}).toPass();
	await expect(admin.getByTestId('game-history-summary')).toContainText('Games');
	await expect(admin.getByTestId('game-history-scripts')).toContainText('Trouble Brewing');
	expect(await crampedTables(admin)).toEqual([]);
	if (testInfo.project.name.startsWith('tablet')) {
		// Wide enough for every column: who won and what finished it.
		await expect(game).toContainText('Good');
		await expect(game).toContainText('End game');
	}
	await adminContext.close();
});

// Trevor, 2026-12-23: "Improve checking access... For admin pages." The server's answers are made
// up here, as only what the page shows while it waits, or is refused, is asked.
test('an admin who comes back sees the page at once, and a failed load can be tried again', async ({
	page
}) => {
	let admin = true;
	let list: 'answer' | 'fail' | 'refuse' = 'answer';
	let release = () => {};
	let held = Promise.resolve();
	const hold = () => (held = new Promise<void>((done) => (release = done)));
	await page.route('**/api/auth/session', async (route) => {
		await held;
		const user = { id: 'calm-otter-lamp', email: 'admin@example.com', username: 'Ines' };
		await route.fulfill({ json: { user, admin, delivery: 'email' } });
	});
	await page.route('**/api/admin/games', async (route) => {
		await held;
		if (list === 'fail') return route.abort();
		if (list === 'refuse') return route.fulfill({ status: 404, body: 'Not found' });
		return route.fulfill({ json: { games: [] } });
	});
	const table = page.getByTestId('live-games');
	const checking = page.getByText('Checking access…');

	// The first time, this device doesn't know yet.
	hold();
	await page.goto('/live-games');
	await expect(checking).toBeVisible();
	release();
	await expect(table).toContainText('No games');

	// After that the page is there before either answer.
	hold();
	await page.reload();
	await expect(table).toContainText('Loading…');
	await expect(checking).toHaveCount(0);
	release();
	await expect(table).toContainText('No games');

	// A list that doesn't come isn't a refusal.
	list = 'fail';
	await page.reload();
	await expect(page.getByRole('alert').getByText('This page did not load.')).toBeVisible();
	await expect(page.getByText('Only admin accounts see live games.')).toHaveCount(0);
	list = 'answer';
	await page.getByRole('button', { name: 'Try again' }).tap();
	await expect(table).toContainText('No games');

	// No longer an admin: the server refuses, and the page says so.
	admin = false;
	list = 'refuse';
	await page.reload();
	await expect(page.getByText('Only admin accounts see live games.')).toBeVisible();
	await expect(table).toHaveCount(0);
});
