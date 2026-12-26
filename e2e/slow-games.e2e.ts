import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { demoRoom, join } from './demo-room.ts';
import { closePane, openPane } from './players.ts';
import { agreeToSlow, makeSlow } from './slow-game.ts';
import { tapStartGame } from './start-game.ts';
import { openTab, playerFrame } from './tabs.ts';

// A slow game (plan M198; Trevor, 2026-12-25: "Slow games sound interesting") goes on for weeks,
// so its room is its own: the Storyteller can run other games meanwhile, and nobody in the slow
// one is moved.

async function newGame(page: Page): Promise<string> {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	return new URL(page.url()).pathname;
}

/** The room code on a game's Room page, once the room is there. */
async function roomCode(page: Page, board: string): Promise<string> {
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = page.getByTestId('share-code');
	await expect(code).toHaveText(/^\d{3} \d{3}$/);
	return (await code.textContent())!.replace(/\s/g, '');
}

/** Deletes the game at the top of Home, once it is the one at `board`. */
async function deleteLastGame(page: Page, board: string): Promise<void> {
	await expect(page.getByTestId('last-game')).toHaveAttribute('href', board);
	await page.getByRole('main').getByRole('button', { name: 'Last game options' }).tap();
	await page.getByRole('menuitem', { name: 'Delete game' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete this game?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
}

test(
	'a slow game keeps its own room while another game is played, until it is deleted',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.slow();
		const slow = await newGame(page);
		const code = await roomCode(page, slow);
		await makeSlow(page, slow);
		await page.goto('/');
		expect(await roomCode(page, slow)).toBe(code);

		const context = await browser.newContext({ ...testInfo.project.use });
		const phone = await context.newPage();
		await phone.goto(`/join/${code}`);
		await agreeToSlow(phone);
		await expect(phone.getByTestId('player-status-row')).toBeVisible();

		// Another game gets another room.
		const other = await newGame(page);
		expect(await roomCode(page, other)).not.toBe(code);
		await expect(phone).toHaveURL(new RegExp(`/join/${code}$`));

		// The player's list says which game is the slow one.
		await phone.goto('/join');
		await expect(phone.getByTestId('recent-rooms').getByRole('listitem')).toContainText([
			'Slow game'
		]);
		await phone.goto(`/join/${code}`);
		await expect(phone.getByTestId('player-status-row')).toBeVisible();

		// The slow game opens on its own room again.
		expect(await roomCode(page, slow)).toBe(code);

		// The other game is the last one played. Deleting it leaves the slow game's room be;
		// deleting the slow game closes its room, though no screen of the game is open.
		await page.goto('/');
		await deleteLastGame(page, other);
		await expect(page.getByTestId('last-game')).toHaveAttribute('href', slow);
		await expect(phone.getByTestId('player-status-row')).toBeVisible();
		await deleteLastGame(page, slow);
		await expect(phone.getByRole('alert')).toHaveText('The Storyteller closed this room.');
		await context.close();
	}
);

// The Storyteller has to be away for three days, so the test tells the phone they were; the
// room's own part is in worker/room-stand-in.test.ts.
test('someone watching offers to run a slow game whose Storyteller is away, and takes it over', async ({
	page,
	browser
}, testInfo) => {
	const board = await newGame(page);
	const code = await roomCode(page, board);
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	const since = Date.UTC(2026, 11, 21, 12);
	const said: { type: string }[] = [];
	let tell: (standIn: object) => void = () => {};
	await phone.routeWebSocket(/\/api\/room\//, (ws) => {
		const server = ws.connectToServer();
		let view: object | undefined;
		let standIn: object = { since, mayOffer: true };
		const send = () => view && ws.send(JSON.stringify({ ...view, standIn }));
		tell = (next) => {
			standIn = next;
			send();
		};
		ws.onMessage((data) => {
			const message = JSON.parse(String(data)) as { type: string };
			if (message.type.startsWith('stand-in')) said.push(message);
			else server.send(data);
		});
		server.onMessage((data) => {
			const message = JSON.parse(String(data)) as { type: string };
			if (message.type !== 'player-view') return ws.send(data);
			view = message;
			send();
		});
	});
	await phone.goto(`/join/${code}`);
	const card = phone.getByTestId('stand-in-card');
	await expect(card).toContainText('They haven’t opened this game since Dec 21, 2026.');
	await card.getByRole('button', { name: 'Offer to run it' }).tap();
	expect(said).toEqual([{ type: 'stand-in', on: true }]);

	// A seated player is asked about someone else's offer.
	tell({ since, offer: { name: 'Dan', agreed: 1, needed: 3 }, asked: { agreed: false } });
	await expect(card).toContainText(
		'Dan offers to run it. Players who agree so far: 1 of the 3 needed.'
	);
	await card.getByRole('button', { name: 'Agree' }).tap();
	expect(said.at(-1)).toEqual({ type: 'stand-in-agree', to: 'Dan', on: true });
	// Closed, it stays closed until there is something new to say.
	await card.getByRole('button', { name: 'Close' }).tap();
	await expect(card).toHaveCount(0);

	tell({ since, offer: { name: 'Me', agreed: 3, needed: 3, mine: true }, take: true });
	await card.getByRole('button', { name: 'Take over' }).tap();
	await expect(phone.getByRole('dialog', { name: 'Room transfer' })).toContainText(
		'Most players agreed.'
	);
	await context.close();
});

test('a slow game’s night and day each say how long is left, and the Storyteller moves the end', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const board = await newGame(page);
	const code = await roomCode(page, board);
	await makeSlow(page, board, { standIn: true });
	await page.goto(board);
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await agreeToSlow(phone);
	const status = phone.getByTestId('players-status');
	await expect(status).toContainText('Setup');

	// One character, so the bank offers Start game.
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const seat = page.locator('[data-scope="drawer"][data-part="content"]');
	await seat.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Imp', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seat).toBeHidden();
	const bank = page.getByRole('list', { name: 'Reminder bank' }).locator('..');
	await tapStartGame(page, bank.getByRole('button', { name: 'Start game', exact: true }));
	await expect(status).toHaveText('Night 1 24 h');
	// The script's page has become the game screen, whose row is the one that must not change.
	await expect(playerFrame(phone).first()).toBeVisible();
	const night = (await status.boundingBox())!;

	await bank.getByRole('button', { name: 'End night', exact: true }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(status).toHaveText('Day 1 48 h');
	await expect(phone.getByTestId('players-timer').getByRole('img')).toBeVisible();
	expect((await status.boundingBox())!.height).toBeCloseTo(night.height, 0);

	// The clock has nothing to start; its controls move the end, here and for the players.
	await closePane(page);
	const timer = page.locator('.toolbar-timer').getByTestId('day-timer');
	await expect(timer.getByRole('button', { name: 'Start timer' })).toHaveCount(0);
	await timer.getByRole('button', { name: 'Time left, 48 h. Change it' }).tap();
	const controls = page.getByTestId('slow-timer-controls');
	/** They made way for a question on a tablet; a phone's sheet stays open under it. */
	const openControls = async () => {
		if (!(await controls.isVisible()))
			await timer.getByRole('button', { name: /^Time left/ }).tap();
	};
	await expect(controls).toContainText(/Ends \w{3}, /);
	const box = (await controls.boundingBox())!;
	await controls.getByRole('button', { name: '1 day more' }).tap();
	await expect(status).toHaveText('Day 1 72 h');
	await controls.getByRole('button', { name: '1 hour less' }).tap();
	await expect(status).toHaveText('Day 1 71 h');
	await controls.getByRole('button', { name: 'End it now' }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the day’s time now?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(status).toHaveText('Day 1 0 min');
	await expect(controls).toContainText('Time’s up. Go on when you’re ready.');
	expect((await controls.boundingBox())!.height).toBeCloseTo(box.height, 0);
	// Given more time, the day goes on.
	await controls.getByRole('button', { name: '1 hour more' }).tap();
	await expect(status).toHaveText('Day 1 60 min');

	// Nobody may take over any more, which can't be turned back on.
	const standIn = controls.getByRole('checkbox', { name: 'Someone can run it if you’re away' });
	await expect(standIn).toBeChecked();
	await controls.getByText('Someone can run it if you’re away').tap();
	const ask = page.getByRole('alertdialog', { name: 'Turn this off?' });
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await openControls();
	await expect(standIn).toBeChecked();
	await controls.getByText('Someone can run it if you’re away').tap();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	// Someone new is told only what still holds.
	const another = await browser.newContext({ ...testInfo.project.use });
	const later = await another.newPage();
	await expect(async () => {
		await later.goto(`/join/${code}`);
		const told = later.getByRole('dialog', { name: 'Slow game' });
		await expect(told).toContainText('are kept until a week');
		await expect(told).not.toContainText('choose someone else', { timeout: 1000 });
	}).toPass();
	await another.close();
	await context.close();
});

test('players nominate and vote while the Storyteller is away, who records it all once back', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const code = await demoRoom(page);
	const board = new URL(page.url()).pathname;
	await makeSlow(page, board);
	await page.goto(board);
	const [cat, eve, hal] = await Promise.all(
		['Cat', 'Eve', 'Hal'].map((name) =>
			join(browser, testInfo.project.use, code, name, { slow: true })
		)
	);
	await expect(cat.getByTestId('players-status')).toHaveText('Day 2 48 h');
	await page.goto('about:blank');

	await cat.getByTestId('grim-seat').nth(6).tap();
	await cat.getByTestId('nominate').tap();
	await cat
		.getByRole('alertdialog', { name: 'Nominate Gus?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	for (const phone of [cat, eve, hal]) await openTab(phone, 'Votes');
	const [catVotes, eveVotes, halVotes] = [cat, eve, hal].map((p) => p.getByTestId('slow-votes'));
	await expect(eveVotes).toContainText(/Gus.*0 votes.*Cat/s);
	const before = await eveVotes.getByRole('button').last().boundingBox();
	await eveVotes.getByRole('button', { name: 'Vote', exact: true }).tap();
	await expect(catVotes).toContainText('1 vote');
	expect((await eveVotes.getByRole('button').last().boundingBox())!.width).toBeCloseTo(
		before!.width,
		0
	);
	await halVotes.getByRole('button', { name: 'Use ghost vote' }).tap();
	await catVotes.getByRole('button', { name: 'Vote', exact: true }).tap();
	await catVotes.getByRole('button', { name: 'Voted. Take back your vote' }).tap();
	await expect(eveVotes).toContainText('2 votes');

	// Back at the board, the nomination and its hands are in the day's log.
	await page.goto(board);
	const row = (await openPane(page, 'Votes')).getByTestId('nomination-log').locator('[data-entry]');
	await expect(row.filter({ hasText: /Nominated by\s+Cat/ })).toContainText('2 votes');
	await closePane(page);
	const bank = page.locator('[data-tray]');
	await bank.getByRole('button', { name: 'Close votes' }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the day’s time now?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(bank.getByRole('button', { name: 'Execution', exact: true })).toBeEnabled();
	await expect(eve.getByTestId('player-pane-votes')).toContainText('Votes are closed');
	await expect(catVotes.getByRole('button', { name: 'Vote', exact: true })).toBeDisabled();
	// Recorded, so the town's History has it too.
	await openTab(eve, 'History');
	await expect(eve.getByTestId('player-history')).toContainText(/Gus.*2 votes/s);
	await Promise.all([cat, eve, hal].map((phone) => phone.context().close()));
});

test('a player plans a vote, a nomination and a night answer, which only they see', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const code = await demoRoom(page);
	const board = new URL(page.url()).pathname;
	await makeSlow(page, board);
	await page.goto(board);
	const [cat, eve] = await Promise.all(
		['Cat', 'Eve'].map((name) => join(browser, testInfo.project.use, code, name, { slow: true }))
	);
	await expect(cat.getByTestId('players-status')).toHaveText('Day 2 48 h');
	await cat.getByTestId('grim-seat').nth(6).tap();
	await cat.getByTestId('nominate').tap();
	await cat
		.getByRole('alertdialog', { name: 'Nominate Gus?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	for (const phone of [cat, eve]) await openTab(phone, 'Votes');
	const plans = eve.getByTestId('slow-plans');
	await expect(plans).toContainText('No plans');

	await eve.getByTestId('slow-votes').getByRole('button', { name: 'Plan' }).tap();
	const vote = eve.getByRole('dialog', { name: 'Plan your vote' });
	await expect(vote).toContainText(/Your vote on\s+Gus/);
	await vote.getByLabel('When').tap();
	await eve.getByRole('option', { name: '1 hour before the day ends' }).tap();
	await vote.getByLabel('Only if').tap();
	await eve.getByRole('option', { name: 'Cat' }).tap();
	await vote.getByRole('button', { name: 'Confirm' }).tap();
	await expect(vote).toBeHidden();
	await expect(plans).toContainText(
		/Vote for\s+Gus\s+1 hour before the day ends, if it has a vote from\s+Cat/
	);

	await eve.getByRole('button', { name: 'Plan a night answer' }).tap();
	const answer = eve.getByRole('dialog', { name: 'Plan a night answer' });
	const confirm = answer.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	await answer.getByLabel('Choose').tap();
	await eve.getByRole('option', { name: 'Dev' }).tap();
	await eve.keyboard.press('Escape');
	await confirm.tap();
	await expect(plans).toContainText(/Tonight, choose\s+Dev\s+When the Storyteller asks you/);

	await eve.getByRole('button', { name: 'Plan a nomination' }).tap();
	const nominate = eve.getByRole('dialog', { name: 'Plan a nomination' });
	await expect(nominate.getByLabel('When')).toContainText('As nominations close');
	await nominate.getByRole('button', { name: 'Confirm' }).tap();
	await expect(plans.getByRole('listitem')).toHaveCount(3);
	await plans.getByRole('button', { name: 'Remove this plan' }).nth(2).tap();
	await expect(plans.getByRole('listitem')).toHaveCount(2);
	await expect(cat.getByTestId('slow-plans')).toContainText('No plans');

	// The day ends with Eve's app closed, and her vote is in.
	await cat.getByTestId('slow-votes').getByRole('button', { name: 'Vote', exact: true }).tap();
	await expect(cat.getByTestId('slow-votes')).toContainText('1 vote');
	await eve.goto('about:blank');
	await page.locator('[data-tray]').getByRole('button', { name: 'Close votes' }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the day’s time now?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(cat.getByTestId('slow-votes')).toContainText(/2 votes.*Cat.*Eve/s);
	await Promise.all([cat, eve].map((phone) => phone.context().close()));
});
