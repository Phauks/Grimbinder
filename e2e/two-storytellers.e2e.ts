import { expect, test, type Page } from '@playwright/test';
import { demoRoom, enter } from './demo-room.ts';
import { nameStoryteller } from './new-game.ts';
import { closePane, openPane, openPlayers } from './players.ts';
import { boardSeat } from './reminder-bank.ts';

// Two Storytellers run one game on their own devices (plan M237), totally equal (Trevor,
// 2026-11-03): what one does shows on the other's board, with one undo for both. What happens when
// they change the same thing at once is in core/sync/shared-game.test.ts.

const sheetOf = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

async function openSeat(page: Page, number: number) {
	await closePane(page);
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = sheetOf(page);
	await expect(sheet.getByRole('button', { name: 'Edit player name' })).toBeVisible();
	return sheet;
}

async function closeSeat(page: Page) {
	await page.keyboard.press('Escape');
	await expect(sheetOf(page)).toBeHidden();
}

async function markDead(page: Page, number: number) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'The Beast', exact: true }).tap();
	await closeSeat(page);
}

async function rename(page: Page, number: number, name: string) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await closeSeat(page);
}

/** A line to the room that can be cut and mended. */
async function line(page: Page) {
	let cut = false;
	let close: () => void = () => {};
	await page.routeWebSocket(/\/api\/room\//, (ws) => {
		if (cut) return void ws.close({ code: 1001 });
		const server = ws.connectToServer();
		ws.onMessage((data) => server.send(data));
		server.onMessage((data) => ws.send(data));
		close = () => {
			void server.close();
			void ws.close({ code: 1001 });
		};
	});
	return {
		cut() {
			cut = true;
			close();
		},
		mend() {
			cut = false;
		}
	};
}

test('two Storytellers run one game, each on their own device', async ({
	page: morgan,
	browser
}, testInfo) => {
	test.slow();
	const code = await demoRoom(morgan);
	await nameStoryteller(morgan, 'Morgan');
	const riley = await (await browser.newContext(testInfo.project.use)).newPage();
	const rileysLine = await line(riley);
	await enter(riley, code, 'Riley');

	// Morgan asks Riley, told first what Riley will see.
	const players = await openPlayers(morgan);
	await players.getByTestId('add-storyteller').tap();
	const add = morgan.getByRole('dialog', { name: 'Add a Storyteller' });
	await expect(add).toContainText(
		'They’ll see and change everything here, your earlier notes too.'
	);
	await add
		.getByTestId('ask-storyteller')
		.filter({ hasText: 'Riley' })
		.getByRole('button', { name: 'Ask' })
		.tap();
	const join = riley.getByRole('dialog', { name: 'Run this game together?' });
	await expect(join).toContainText('You’ll both see, change and keep everything');
	await join.getByRole('button', { name: 'Join them' }).tap();
	await expect(riley).toHaveURL(/\/game\/[\w-]+$/);
	await expect(riley.getByTestId('seat')).toHaveCount(8);
	await expect(add).toBeHidden();

	// The seat Riley has open is ringed on Morgan's board, with Riley's name.
	const rows = players.getByTestId('room-storyteller');
	await expect(rows).toHaveCount(2);
	await expect(rows.first()).toContainText('You');
	await openSeat(riley, 3);
	await expect(rows.nth(1)).toContainText(/Riley.*In .+’s seat/s);
	await closePane(morgan);
	const ring = morgan.getByTestId('storyteller-ring');
	await expect(ring).toHaveAttribute('data-seat', '3');
	await expect(ring).toHaveText('Riley');
	await closeSeat(riley);
	await expect(ring).toHaveCount(0);

	// One game, one History to go back in, which says whose change it was.
	const alive = (page: Page) => page.locator('[data-testid="seat"]:not([data-dead="true"])');
	const living = await alive(morgan).count();
	await markDead(riley, 3);
	await expect(boardSeat(morgan, 3)).toHaveAttribute('data-dead', 'true');
	const history = (await openPane(morgan, 'History')).getByTestId('history');
	await expect(history.getByRole('listitem').first()).toContainText('Riley');
	await expect(history).toContainText('Storyteller named Morgan and Riley');
	await expect(history).not.toContainText('Storyteller named Riley');
	await history.getByRole('button', { name: 'Restore' }).first().tap();
	await morgan
		.getByRole('alertdialog', { name: 'Restore?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(alive(riley)).toHaveCount(living);

	// Out of reach for a while, each goes on, and both changes are there once Riley is back. The
	// seat both changed stays as Morgan left it, until Riley says otherwise.
	rileysLine.cut();
	await markDead(riley, 4);
	await rename(riley, 6, 'Robyn');
	await markDead(morgan, 5);
	await rename(morgan, 6, 'Robin');
	rileysLine.mend();
	for (const page of [morgan, riley]) {
		await expect(boardSeat(page, 4)).toHaveAttribute('data-dead', 'true', { timeout: 40_000 });
		await expect(boardSeat(page, 5)).toHaveAttribute('data-dead', 'true');
	}

	const clash = riley.getByRole('dialog', { name: 'You both changed this' });
	await expect(clash.getByTestId('storytellers-clash')).toContainText(/Morgan.*Robin.*Robyn/s);
	await clash.getByRole('button', { name: 'Use mine' }).tap();
	await expect(clash).toBeHidden();
	await expect(boardSeat(morgan, 6)).toHaveAccessibleName(/Robyn/);

	// Riley leaves, and Morgan goes on alone.
	const theirs = await openPlayers(riley);
	await theirs
		.getByTestId('room-storyteller')
		.filter({ hasText: 'You' })
		.getByRole('button', { name: /^What to do about/ })
		.tap();
	await riley.getByRole('menuitem', { name: 'Stop running this game' }).tap();
	await riley
		.getByRole('alertdialog', { name: 'Stop running this game' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(riley).toHaveURL(new RegExp(`/join/${code}`));
	await expect((await openPlayers(morgan)).getByTestId('room-storyteller')).toHaveCount(1);
	await expect(boardSeat(morgan, 4)).toHaveAttribute('data-dead', 'true');
	await riley.context().close();
});
