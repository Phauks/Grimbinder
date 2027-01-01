import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { openSoundSettings } from './board-menu.ts';
import { noteMadeSounds } from './recordings.ts';
import { closePane, openPane, sessionSection } from './players.ts';
import { openTab } from './tabs.ts';
import { pickExecuted, startExecution } from './execution.ts';
import { putReminder } from './reminder-bank.ts';

// Votes on nominations from players' phones (plan M133; Trevor's pick for players, 2026-12-17:
// "B", on the board; the Storyteller taps the clock, his pick of 2026-12-22, "F"). What a phone may send and see is room-nomination-vote.test.ts's.

/** The rows of the pane's Votes. */
const logged = (pane: Locator) => pane.getByTestId('nomination-log').locator('[data-entry]');

const seat = (page: Page, number: number) => page.getByTestId('seat').nth(number - 1);

test('a nomination opens a vote on the phones, counted round the table and recorded', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	// A game round a table keeps its votes there, and its board plain, until this is on.
	await expect(page.getByTestId('nomination-marks')).toHaveCount(0);
	const settings = await sessionSection(page, 'Players’ devices');
	const setting = settings.getByRole('checkbox', {
		name: 'Votes on players’ devices',
		includeHidden: true
	});
	await expect(setting).not.toBeChecked();
	await settings.getByText('Votes on players’ devices', { exact: true }).tap();
	await expect(setting).toBeChecked();
	await closePane(page);

	// Votes have sounds of their own (a sound designer's list, 2026-12-22).
	const sound = await openSoundSettings(page);
	for (const [moment, name] of [
		['A vote is counted', 'Chime'],
		['You raise your hand to vote', 'Buzzer']
	]) {
		await sound.getByRole('combobox', { name: moment, exact: true }).tap();
		await page.getByRole('option', { name, exact: true }).tap();
	}
	await sound.getByRole('button', { name: 'Close' }).first().tap();
	await expect(sound).toBeHidden();

	const [cat, eve] = await Promise.all(
		['Cat', 'Eve'].map((name) => join(browser, info.project.use, code, name))
	);
	for (const phone of [cat, eve]) await noteMadeSounds(phone);
	const [catHeard, eveHeard] = [cat, eve].map((phone) => phone.locator('html'));
	await expect(cat.getByTestId('raise-hand')).toHaveCount(0);

	// Eve, in seat 5, nominates Gus.
	await seat(page, 5).getByTestId('nomination-marks').tap();
	const chooser = page.getByRole('dialog', { name: 'Who did Eve nominate?' });
	await chooser.getByText('Gus', { exact: true }).tap();
	const clock = page.getByTestId('nomination-vote');
	// It starts with 3, 2, 1 on every board, before the count can (Trevor, 2026-12-24), and one
	// arrow shows who nominated whom (his pick the same day, "A").
	for (const board of [page, cat, eve]) {
		await expect(board.getByTestId('vote-countdown')).toBeVisible();
		await expect(board.getByTestId('nomination-arrow')).toBeVisible();
	}
	await expect(clock.getByRole('button', { name: 'Start the count' })).toBeDisabled();
	await expect(clock.getByTestId('vote-countdown')).toHaveCount(0);
	await expect(clock.getByRole('button', { name: 'Start the count' })).toBeEnabled();
	// The votes, those needed, and how many of the town are alive (Trevor, 2026-12-27).
	for (const board of [page, cat, eve]) {
		await expect(board.getByTestId('vote-count')).toHaveText(/^0\s*votes$/);
		await expect(board.getByTestId('vote-sign')).toHaveText(/^3 needed\s*6\/8 alive$/);
	}
	// The day can't go on to the execution with a vote open.
	await expect(page.getByRole('button', { name: 'Execution', exact: true })).toBeDisabled();

	// Cat raises a hand, and everyone sees it. Hal, dead with no phone here, has theirs raised by
	// a tap on their seat.
	const vote = cat.getByTestId('nomination-vote');
	await expect(vote).toContainText('Gus');
	await cat.getByRole('button', { name: 'Raise hand' }).tap();
	await expect(cat.getByRole('button', { name: 'Lower hand' })).toBeVisible();
	await expect(eve.getByTestId('vote-hand')).toHaveCount(1);
	// Their own hand is heard on their phone alone.
	await expect(catHeard).toHaveAttribute('data-made', ' buzzer');
	await expect(eveHeard).not.toHaveAttribute('data-made');
	await expect(page.getByTestId('vote-hand')).toHaveCount(1);
	await seat(page, 8).tap();
	await expect(cat.getByTestId('vote-hand')).toHaveCount(2);

	// The count goes round by itself, and waits when it is paused; a counted hand stays.
	await clock.getByRole('button', { name: 'Start the count' }).tap();
	await expect(cat.getByTestId('vote-count')).toHaveText(/^2\s*votes$/, { timeout: 15_000 });
	await expect(eveHeard).toHaveAttribute('data-made', ' chime');
	await expect(catHeard).toHaveAttribute('data-made', /chime/);
	await clock.getByRole('button', { name: 'Pause the count' }).tap();
	await expect(cat.getByTestId('raise-hand')).toBeDisabled();
	await clock.getByRole('button', { name: 'Start the count' }).tap();

	// Everyone is counted, so the next tap saves the votes with the nomination. Every board says
	// what came of it (Trevor, 2026-12-24), then is its own again.
	const save = clock.getByRole('button', { name: 'Save the votes' });
	await expect(save).toBeVisible({ timeout: 15_000 });
	await save.tap();
	for (const board of [page, cat, eve]) {
		const outcome = board.getByTestId('vote-outcome');
		await expect(outcome).toContainText(/The nomination of\s+Gus\s+failed/);
		await expect(outcome).toContainText('Nobody is on the block');
	}
	await page.screenshot({ path: `test-results/outcome-${info.project.name}.png` });
	await clock.getByRole('button', { name: 'Close' }).tap();
	await expect(clock).toBeHidden();
	await expect(vote).toBeHidden();
	await expect(page.getByTestId('day-timer')).toBeVisible();
	await expect(
		(await openPane(page, 'History')).getByText(/: 2 votes, \d needed/).first()
	).toBeVisible();
	// The log says who (Trevor, 2026-12-22).
	const row = logged(await openPane(page, 'Votes')).nth(2);
	await expect(row.getByTestId('player-badge')).toHaveText(['Gus', /./, 'Cat', 'Hal']);
	await expect(row).toContainText('Not enough');
});

// Trevor, 2026-12-22: "Make sure Storyteller has vote and nomination log", in a view of its own
// (picked "B: Its own view, Votes"). What each result means is nomination-log.test.ts's.
test('Votes lists every day, and a tap sets who voted by hand', async ({ page }, info) => {
	await page.goto('/features');
	const demo = () => page.evaluate(() => localStorage.getItem('grim-games:showcase:v1'));
	await expect.poll(demo).toContain('day');
	await page.goto(`/game/${(JSON.parse((await demo())!) as { day: string }).day}`);
	await expect(page.getByTestId('seat')).toHaveCount(8);

	const votes = (await openPane(page, 'Votes')).getByTestId('pane-votes');
	await expect(votes.getByRole('heading')).toHaveText(['Day 2', 'Day 1']);
	const [short, fay, hal] = [0, 1, 2].map((n) => logged(votes).nth(n));
	await expect(short).toContainText('Not enough');
	await expect(hal).toContainText('Executed');
	// An earlier day is only read.
	await expect(hal.getByRole('button')).toHaveCount(0);

	await expect(fay).toContainText('Votes not set');
	// In view first: a tap would scroll a short pane to it, and only the row's own place counts.
	await fay.getByRole('button').scrollIntoViewIfNeeded();
	const before = await fay.boundingBox();
	await fay.getByRole('button').tap();
	const dialog = page.getByRole('dialog', { name: /^Votes for/ });
	for (const name of ['Ana', 'Ben', 'Cat', 'Eve'])
		await dialog.getByRole('button', { name, exact: true }).tap();
	await expect(dialog.getByTestId('votes-sum')).toHaveText(/4\s+votes, 3 needed/);
	await dialog.screenshot({ path: `test-results/votes-by-hand-${info.project.name}.png` });
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toBeHidden();
	await expect(fay).toContainText('On the block');
	// Their seat says so too, for as long as they are (Trevor, 2026-12-24).
	await expect(page.getByTestId('on-the-block')).toHaveText(/On the block\s*4/);
	await expect(fay.getByTestId('player-badge')).toHaveText([
		'Fay',
		'Ana',
		'Ana',
		'Ben',
		'Cat',
		'Eve'
	]);
	expect((await fay.boundingBox())!.y).toBe(before!.y);

	// Put right, it starts from who voted.
	await fay.getByRole('button').tap();
	await expect(dialog.getByRole('button', { name: 'Ben', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	for (const name of ['Ben', 'Cat']) await dialog.getByRole('button', { name, exact: true }).tap();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(fay).toContainText('Not enough');
	await expect(page.getByTestId('on-the-block')).toHaveCount(0);
});

test(
	'a nomination taken back, or Cancel, closes its vote',
	{ tag: '@data-check' },
	async ({ page }) => {
		await demoRoom(page);
		const id = new URL(page.url()).pathname.split('/')[2];
		await page.evaluate(
			(key) => localStorage.setItem(key, JSON.stringify({ phoneVotes: true })),
			`grim-games:game-settings:v1:${id}`
		);
		await page.reload();
		const clock = page.getByTestId('nomination-vote');
		const marks = seat(page, 5).getByTestId('nomination-marks');
		const chooser = page.getByRole('dialog', { name: 'Who did Eve nominate?' });
		await marks.tap();
		await chooser.getByText('Gus', { exact: true }).tap();
		await expect(clock).toBeVisible();
		await marks.tap();
		await chooser.getByRole('button', { name: 'None' }).tap();
		await expect(clock).toBeHidden();
		await marks.tap();
		await chooser.getByText('Gus', { exact: true }).tap();
		await clock.getByRole('button', { name: 'Cancel' }).tap();
		await expect(clock).toBeHidden();
		// The nomination itself stays.
		await expect(seat(page, 5).getByTestId('nominator-mark')).toHaveAttribute('data-on');
	}
);

// Trevor, 2026-12-22: "Clocktower should allow nominations and view without storyteller. But
// storyteller initiates vote count. Storyteller should allow setting to mute non nominators or
// nominated", per part since 2026-12-23 ("B: Accusation, defence and vote apart"); from the sheet of the player they tap (his pick the same day, "B").
test('a player nominates from their phone, everyone sees it, and each part says who can talk', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	const session = await openPane(page, 'Call');
	const part = (name: string) =>
		session.getByTestId('who-can-talk').getByRole('combobox', { name, exact: true });
	await expect(part('Accusation')).toBeDisabled();
	// A call turns votes on phones on by itself (no SFU in CI: the call is on, not set up).
	await session.getByText('Voice', { exact: true }).tap();
	for (const [name, choice] of [
		['Accusation', 'Only the nominator'],
		['Defence', 'Only the nominated player'],
		['Vote', 'Only the Storyteller']
	]) {
		await expect(part(name)).toHaveText('Everyone');
		await part(name).tap();
		await page.getByRole('option', { name: choice, exact: true }).tap();
		await expect(part(name)).toHaveText(choice);
	}
	await closePane(page);

	const [cat, dev] = await Promise.all(
		['Cat', 'Dev'].map((name) => join(browser, info.project.use, code, name))
	);
	const nominate = cat.getByTestId('nominate');
	// Fay has been nominated today: the button stays in place, off.
	await cat.getByTestId('grim-seat').nth(5).tap();
	await expect(nominate).toBeDisabled();
	await cat.keyboard.press('Escape');
	await expect(nominate).toBeHidden();
	await cat.getByTestId('grim-seat').nth(6).tap();
	await expect(nominate).toBeEnabled();
	await cat.screenshot({ path: `test-results/nominate-${info.project.name}.png` });
	// It asks first (Trevor, 2026-12-24), and Cancel sends nothing.
	const ask = cat.getByRole('alertdialog', { name: 'Nominate Gus?' });
	await nominate.tap();
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(ask).toBeHidden();
	await expect(page.getByTestId('nomination-vote')).toHaveCount(0);
	await nominate.tap();
	await ask.getByRole('button', { name: 'Confirm' }).tap();

	// Its vote is on every board at once; the count waits for the Storyteller.
	await expect(nominate).toBeHidden();
	for (const screen of [cat, dev, page])
		await expect(screen.getByTestId('nomination-vote')).toContainText('Gus');
	// Each part names who can talk on every board, and tells the ones who can't.
	const clock = page.getByTestId('nomination-vote');
	const talking = async (words: string) => {
		for (const screen of [cat, dev, page])
			await expect(screen.getByTestId('talking-now')).toHaveText(words);
	};
	await talking('Accusation Cat');
	await expect(dev.getByText('Accusation: only Cat can talk')).toBeVisible();
	await expect(cat.getByText('Accusation: only Cat can talk')).toHaveCount(0);
	await page.screenshot({ path: `test-results/who-can-talk-${info.project.name}.png` });
	await clock.getByRole('button', { name: 'On to the defence' }).tap();
	await talking('Defence Gus');
	await expect(cat.getByText('Defence: only Gus can talk')).toBeVisible();
	await dev.getByRole('button', { name: 'Raise hand' }).tap();
	await clock.getByRole('button', { name: 'Start the count' }).tap();
	await talking('Vote The Storyteller');
	const save = clock.getByRole('button', { name: 'Save the votes' });
	await expect(save).toBeVisible({ timeout: 20_000 });
	await save.tap();
	await expect(dev.getByText('People can hear you again')).toBeVisible();
	await clock.getByRole('button', { name: 'Close' }).tap();
	await expect(dev.getByTestId('nomination-vote')).toBeHidden();

	// Recorded once, as if the Storyteller had: Cat has had today's nomination.
	const history = await openPane(page, 'History');
	await expect(history.getByText(/: 1 vote, \d needed/)).toHaveCount(1);
	await cat.getByTestId('grim-seat').nth(0).tap();
	await expect(nominate).toBeDisabled();
});

// Trevor, 2026-12-24: "Do not allow nominations until storyteller has opened nominations", from
// the board's next step (his pick, "B"), and "Show special / different vote button when a player
// is dead and using their ghost vote".
test('players nominate once the Storyteller opens nominations, and a ghost vote says it is one', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	const settings = await sessionSection(page, 'Players’ devices');
	await settings.getByText('Votes on players’ devices', { exact: true }).tap();
	const withTown = settings.getByRole('checkbox', {
		name: 'Open nominations when you call the town',
		includeHidden: true
	});
	await expect(withTown).not.toBeChecked();
	await closePane(page);

	// Someone has nominated today, so they are open; the next day starts with them closed.
	const bank = page.locator('[data-tray]');
	const step = (name: string) => bank.getByRole('button', { name, exact: true });
	await expect(step('Execution')).toBeVisible();
	await startExecution(page);
	await pickExecuted(page, 'No execution');
	await step('End night').tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await closePane(page);
	await expect(step('Open nominations')).toBeEnabled();

	const [cat, hal] = await Promise.all(
		['Cat', 'Hal'].map((name) => join(browser, info.project.use, code, name))
	);
	const nominate = cat.getByTestId('nominate');
	// Joining lands on the script once this device has its seat.
	await openTab(cat, 'Grim');
	await cat.getByTestId('grim-seat').nth(6).tap();
	await expect(nominate).toBeDisabled();
	await expect(nominate).toHaveText('Nominations aren’t open yet');
	const before = await nominate.boundingBox();
	await page.screenshot({ path: `test-results/open-nominations-${info.project.name}.png` });
	await step('Open nominations').tap();
	await expect(step('Execution')).toBeVisible();
	await expect(cat.getByText('Nominations are open', { exact: true })).toBeVisible();
	await expect(nominate).toHaveText('Nominate');
	expect(await nominate.boundingBox()).toEqual(before);
	// A reload keeps them open.
	await page.reload();
	await expect(step('Execution')).toBeVisible();
	await nominate.tap();
	await cat
		.getByRole('alertdialog', { name: 'Nominate Gus?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();

	const hand = hal.getByTestId('raise-hand');
	await expect(hand).toContainText('Use ghost vote');
	await hal.screenshot({ path: `test-results/ghost-vote-${info.project.name}.png` });
	await expect(cat.getByTestId('raise-hand')).not.toContainText('ghost');
	await hand.tap();
	await expect(hal.getByRole('button', { name: 'Lower hand' })).toBeVisible();
	await expect(page.getByTestId('vote-hand')).toHaveCount(1);
});

// Trevor, 2026-12-24: "Make sure thief and beurocrat properly work", "Make sure bishop
// functionality exists so storyteller can do nominations". What each rule decides is their
// tests files' and phone-vote.test.ts's; this is the board and a player's device counting it.
test('under the Presiding Officer the Storyteller nominates, and a hand worth three counts as three', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	const settings = await sessionSection(page, 'Players’ devices');
	await settings.getByText('Votes on players’ devices', { exact: true }).tap();
	await closePane(page);
	for (const [number, name, traveller] of [
		[1, 'Ana', 'Presiding Officer'],
		[4, 'Dev', 'Election Official']
	] as const) {
		await seat(page, number).tap();
		const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
		await sheet.getByRole('button', { name: 'Seat actions' }).tap();
		await page.getByRole('button', { name: 'Change character' }).tap();
		const picker = page.getByRole('dialog', { name: `Character for ${name}` });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: new RegExp(`^${traveller}(,|$)`) }).tap();
		const change = page.getByRole('alertdialog', { name: 'Change character?' });
		await change.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(change).toBeHidden();
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
	}
	await putReminder(page, '3 Votes', 3);
	const cat = await join(browser, info.project.use, code, 'Cat');

	// A player has no hand to nominate with, so their marks ask who nominated them, and the
	// Storyteller is the first answer.
	await expect(seat(page, 7).getByTestId('nominator-mark')).toHaveCount(0);
	await seat(page, 7).getByTestId('nomination-marks').tap();
	const chooser = page.getByRole('dialog', { name: /^Who nominated Gus/ });
	await chooser.getByTestId('choose-storyteller').tap();
	const clock = page.getByTestId('nomination-vote');
	await expect(clock.getByTestId('vote-count')).toHaveText(/^0/);
	await expect(page.getByText('Only the Storyteller may nominate now.')).toHaveCount(0);

	// What Cat's hand is worth shows once it is counted, on every board.
	await cat.getByRole('button', { name: 'Raise hand' }).tap();
	const vote = cat.getByTestId('nomination-vote');
	await expect(vote.getByTestId('vote-count')).toHaveText(/^0/);
	await clock.getByRole('button', { name: 'Start the count' }).tap();
	for (const board of [clock, vote])
		await expect(board.getByTestId('vote-count')).toHaveText(/^3/, { timeout: 15_000 });
	for (const board of [page, cat]) await expect(board.getByTestId('vote-hand')).toHaveText('+3');
	await cat.screenshot({ path: `test-results/worth-player-${info.project.name}.png` });
	await page.screenshot({ path: `test-results/worth-${info.project.name}.png` });
	const save = clock.getByRole('button', { name: 'Save the votes' });
	await expect(save).toBeVisible({ timeout: 15_000 });
	await save.tap();
	const row = logged(await openPane(page, 'Votes')).filter({
		hasText: 'Nominated by The Storyteller'
	});
	await expect(row).toContainText('Gus');
	await expect(row).toContainText('3 votes');
});
