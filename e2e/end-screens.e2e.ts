import { paneDay, paneButton } from './players.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';

/**
 * The screens Trevor picked on 2026-11-03 for the bigger How to Run mechanics (M32): the
 * Devil's Duel's contest in its own dialog, the
 * Carpetbagger as a Winner of its own and the
 * Panhandler's vote tokens added on the Panhandler's sheet.
 */

async function startGame(page: Page) {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

const sheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

async function openSeat(page: Page, number: number) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	await expect(sheet(page).getByRole('button', { name: 'Edit player name' })).toBeVisible();
	return sheet(page);
}

async function closeSeat(page: Page) {
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toBeHidden();
}

/** Gives a seat a character, from the script or (with `offScript`) from any. */
async function choose(page: Page, number: number, name: string, offScript = false) {
	const seat = await openSeat(page, number);
	await seat.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	if (offScript) await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name, exact: true }).tap();
	await closeSeat(page);
}

async function markDead(page: Page, number: number) {
	const seat = await openSeat(page, number);
	await seat.getByRole('combobox', { name: 'Status: Alive' }).tap();
	const status = page.getByRole('listbox');
	await status.getByRole('option').filter({ hasNotText: 'Alive' }).first().tap();
	await expect(status).toBeHidden();
	await closeSeat(page);
}

async function menu(page: Page, action: string) {
	await paneButton(page, 'Session', action);
}

test('the fiddle contest runs in its own dialog and opens End game with its result', async ({
	page
}) => {
	test.slow();
	await startGame(page);
	await choose(page, 1, 'Card Counter');
	await choose(page, 2, 'Outlaw');
	await menu(page, 'Add rule');
	const adding = page.getByRole('dialog', { name: 'Add rule' });
	await adding.getByRole('button', { name: "Devil's Duel", exact: true }).tap();
	await expect(adding).toBeHidden();

	await paneDay(page);
	const day = page.getByTestId('pane-day');
	await day.locator('li[data-character="devilsduel"]').getByTestId('day-contest').tap();
	const contest = page.getByRole('alertdialog', { name: /Devil's Duel\s+contest/ });
	await expect(contest).toBeVisible();
	// The Beast chooses: the only one is already picked.
	await expect(contest.getByRole('combobox', { name: 'Beast', exact: true })).toContainText(
		'Seat 2'
	);
	await expect(contest.getByRole('button', { name: 'Confirm', exact: true })).toBeDisabled();
	// Only good players may be picked.
	await contest.getByRole('combobox', { name: 'Picked', exact: true }).tap();
	await expect(page.getByRole('option', { name: /Seat 2/ })).toHaveCount(0);
	await page.getByRole('option', { name: /Seat 1/ }).tap();
	// No votes yet: a tie, which evil wins.
	await expect(contest.getByTestId('contest-result')).toHaveText(/Tie\s*Evil wins/);
	await contest.getByRole('combobox', { name: 'Votes for Picked' }).tap();
	await page.getByRole('option', { name: '3', exact: true }).tap();
	await expect(contest.getByTestId('contest-result')).toHaveText(/^\s*Good wins\s*$/);
	await contest.screenshot({ path: `test-results/fiddle-contest-${test.info().project.name}.png` });
	await contest.getByRole('button', { name: 'Confirm', exact: true }).tap();

	// End game opens over the board with the contest's winner and the Devil's Duel as how it ended.
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await expect(end).toBeVisible();
	await expect(end.getByRole('combobox', { name: 'Winner' })).toContainText('Good');
	await expect(end.getByRole('combobox', { name: 'How it ended' })).toContainText("Devil's Duel");
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();
});

test(
	'a Carpetbagger is a Winner of its own beside evil',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		await choose(page, 1, 'Carpetbagger', true);
		await choose(page, 2, 'Outlaw');
		await menu(page, 'End game');
		const end = page.getByRole('alertdialog', { name: 'End game?' });
		await end.getByRole('combobox', { name: 'Winner' }).tap();
		// Good, Evil, Evil and the Carpetbagger, Not recorded: the Carpetbagger always wins with good.
		await expect(page.getByRole('option')).toHaveCount(4);
		await page.getByRole('option', { name: /^Evil\s*and/ }).tap();
		await expect(end.getByRole('combobox', { name: 'Winner' })).toContainText(/Evil\s*and/);
		await expect(end.getByRole('combobox', { name: 'Winner' })).toContainText('Carpetbagger');
		await end.screenshot({ path: `test-results/politician-wins-${test.info().project.name}.png` });
		await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(page.getByTestId('game-over')).toBeVisible();
	}
);

test(
	"a dead player's vote token is added on the Panhandler's sheet",
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		await choose(page, 2, 'Loner');
		await markDead(page, 2);
		let seat = await openSeat(page, 1);
		await seat.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: /^Panhandler/ })
			.first()
			.tap();
		await page
			.getByRole('dialog', { name: 'Alignment' })
			.getByRole('button', { name: 'Good' })
			.tap();
		await expect(seat.getByTestId('vote-token-count')).toHaveText('0');
		await seat.getByTestId('vote-token-add').tap();
		const add = page.getByRole('alertdialog', { name: 'Add vote token' });
		// The only dead player gives it; a Loner may register as evil, so either may be told.
		await expect(add.getByRole('combobox', { name: 'From' })).toContainText('Seat 2');
		await expect(add.getByTestId('vote-token-tell')).toHaveText(/Good\s*or\s*Evil/);
		await add.screenshot({ path: `test-results/beggar-token-${test.info().project.name}.png` });
		await add.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(seat.getByTestId('vote-token-count')).toHaveText('1');
		await closeSeat(page);
		// The giver's ghost vote is spent.
		seat = await openSeat(page, 2);
		await expect(seat.getByRole('button', { name: 'Ghost vote' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	}
);
