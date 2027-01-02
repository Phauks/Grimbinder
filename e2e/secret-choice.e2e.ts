import { expect, test, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { startExecution } from './execution.ts';
import { seat, seatSheet } from './first-night.ts';
import { chooseScript, pickOption, toBoard } from './new-game.ts';
import { pickNumber } from './number-select.ts';
import { openPane } from './players.ts';
import { tapStartGame } from './start-game.ts';
import { addRule, readJson } from './table-designer.ts';

// Players choosing in secret, shown together in the middle of the board (plan M247; Trevor's
// pick, 2027-01-01, "A, in the middle of the board"). Who may be sent what, and who wins, is unit
// tested (core/sync/room-secret-choice.test.ts, core/secret-choice/); here it is on the screens.

test.describe.configure({ timeout: 120_000 });

const card = (page: Page) => page.getByTestId('secret-choice');
const face = (page: Page, name: string) =>
	card(page).locator('[data-chooser]').filter({ hasText: name });

/** Starts one from the pane's Votes. */
async function start(page: Page, choice: string, players: readonly string[]) {
	const pane = await openPane(page, 'Votes');
	await pane.getByRole('button', { name: 'Secret choice', exact: true }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Secret choice' });
	await pickOption(page, ask.getByRole('combobox', { name: 'Choice', exact: true }), choice);
	const confirm = ask.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	await ask.getByRole('combobox', { name: 'Players' }).tap();
	for (const name of players) await page.getByRole('option', { name }).tap();
	await page.keyboard.press('Escape');
	await confirm.tap();
	await expect(card(page)).toBeVisible();
}

async function choose(at: ReturnType<Page['locator']>, name: string) {
	const confirm = at.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	await at.getByText(name, { exact: true }).tap();
	await confirm.tap();
}

test('two players choose in secret, one on the Storyteller’s device, and both are shown at once', async ({
	page,
	browser
}, { project }) => {
	const code = await demoRoom(page);
	const ana = await join(browser, project.use, code, 'Ana');
	await start(page, 'Rock paper scissors', ['Ana', 'Fay']);

	// Ana chooses on her own device; the Storyteller hears only that she has.
	await choose(card(ana), 'Paper');
	await expect(face(ana, 'Fay')).toContainText('Choosing');
	await expect(face(page, 'Ana')).toContainText('Has chosen');
	await expect(card(page).getByRole('img', { name: 'Paper' })).toHaveCount(0);

	// Fay has no device, so takes the Storyteller's, which keeps the grimoire covered.
	await face(page, 'Fay').getByRole('button', { name: 'Pass device' }).tap();
	const passed = page.getByTestId('pass-device');
	await choose(passed, 'Rock');
	await expect(passed).toContainText('Hand the device back to the Storyteller');
	await passed.getByRole('button', { name: 'Done' }).tap();

	for (const device of [page, ana]) {
		await expect(device.getByTestId('secret-outcome')).toHaveText(/Ana\s*wins/);
		await expect(card(device)).toContainText('Paper beats rock');
		await expect(face(device, 'Ana')).toHaveAttribute('data-won', 'true');
	}

	// Played again, it asks again; played with their hands, the Storyteller says who won.
	await card(page).getByRole('button', { name: 'Play again' }).tap();
	await expect(card(ana)).toContainText('Choose in secret');
	await card(page).getByRole('button', { name: 'Set winner' }).tap();
	const winner = page.getByRole('alertdialog', { name: 'Set winner' });
	await pickOption(page, winner.getByRole('combobox', { name: 'Winner' }), 'Fay');
	await winner.getByRole('button', { name: 'Confirm' }).tap();
	await expect(ana.getByTestId('secret-outcome')).toHaveText(/Fay\s*wins/);

	// Closed by the Storyteller, it is gone for everyone.
	await card(page).getByRole('button', { name: 'Close' }).tap();
	await expect(card(page)).toBeHidden();
	await expect(card(ana)).toBeHidden();
	await ana.context().close();
});

test('the Mad Dog’s execution is played for, and who dies is filled in', async ({ page }) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await pickNumber(page, 'Players', 7);
	await toBoard(page);
	for (const [number, name] of [
		[1, 'Outlaw'],
		[2, 'Mad Dog']
	] as const) {
		await seat(page, number).tap();
		await seatSheet(page).getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
		if (name === 'Mad Dog') await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: new RegExp(`^${name}(, Recommended)?$`) }).tap();
		await page.keyboard.press('Escape');
		await expect(seatSheet(page)).toBeHidden();
	}
	await tapStartGame(
		page,
		page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: 'Start game', exact: true })
	);
	await startExecution(page);
	await seat(page, 2).tap();
	const ask = page.getByRole('alertdialog', { name: 'End the day?' });
	const played = ask.getByTestId('execution-choice');
	// Nobody nominated them, so they play the Storyteller, unless it is changed.
	const rival = played.getByRole('combobox', { name: 'Rock paper scissors with' });
	await expect(rival).toContainText('Storyteller');
	await pickOption(page, rival, 'Seat 4');
	await played.getByRole('button', { name: 'Play' }).tap();

	const passed = page.getByTestId('pass-device');
	for (const [name, what] of [
		['Seat 2', 'Scissors'],
		['Seat 4', 'Paper']
	]) {
		await face(page, name).getByRole('button', { name: 'Pass device' }).tap();
		await choose(passed, what);
		await passed.getByRole('button', { name: 'Done' }).tap();
	}
	await expect(card(page)).toContainText('Scissors beats paper');
	await card(page)
		.getByRole('button', { name: /Seat 2\s*lives/ })
		.tap();
	await expect(ask.getByRole('combobox', { name: 'Saved by' })).toContainText('Mad Dog');
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(card(page)).toBeHidden();
	await expect(page.locator('[data-testid="seat"][data-dead]')).toHaveCount(0);
});

test('a secret choice is made in the Game designer', async ({ page }) => {
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Name/ }).first().fill('My Game');
	await addRule(page, 'Day', 'Secret choices');
	const one = page.getByTestId('choice-card').first();
	await expect(one.getByRole('textbox', { name: 'Name' }).first()).toHaveValue(
		'Rock paper scissors'
	);
	await one.getByRole('button', { name: 'Add to the list' }).tap();
	await one.getByRole('textbox', { name: 'Name' }).last().fill('Well');
	await one.getByRole('button', { name: 'Icon for Well' }).tap();
	await page.getByRole('dialog', { name: 'Icon' }).getByText('💧').tap();
	await one.getByRole('combobox', { name: 'What Well beats' }).tap();
	for (const name of ['Rock', 'Scissors']) await page.getByRole('option', { name }).tap();
	await page.keyboard.press('Escape');
	await pickOption(page, one.getByRole('combobox', { name: 'A draw' }), 'Play again');
	const { secretChoices } = JSON.parse(await readJson(page)).game;
	expect(secretChoices[0]).toMatchObject({ id: 'rock-paper-scissors', draw: 'again' });
	expect(secretChoices[0].options[3]).toMatchObject({
		...{ name: 'Well', icon: '💧', beats: ['rock', 'scissors'] }
	});
});
