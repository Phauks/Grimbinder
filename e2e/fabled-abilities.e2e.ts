import { paneDay, closePane, paneButton, paneIsSheet } from './players.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { chooseExecution } from './execution.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';
import { putReminder } from './reminder-bank.ts';

/**
 * Omens whose ability players use by day (M15d): any living player may use the Street Prophet once
 * per game while 4 or more players live, and the Storyteller picks a living player of their
 * alignment, who dies by it.
 */

async function startGame(page: Page, script = 'Loose Talk') {
	await page.goto('/new');
	await pickScript(page, script);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

const sheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

async function choose(page: Page, number: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	await sheet(page).getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	await picker.getByRole('button', { name, exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toBeHidden();
}

async function addFabled(page: Page, name: string) {
	await paneButton(page, 'Session', 'Add rule');
	const adding = page.getByRole('dialog', { name: 'Add rule' });
	await adding.getByRole('button', { name, exact: true }).tap();
	await expect(adding).toBeHidden();
}

const boardSeat = (page: Page, start: string) =>
	page.locator(`[data-testid="seat"][aria-label^="${start}"]`);

test('any living player uses the Street Prophet once, and their ally dies by it', async ({
	page
}) => {
	// Two characters and an Omen to place first.
	test.slow();
	await startGame(page);
	await choose(page, 1, 'Surveyor');
	await choose(page, 2, 'Hypnotist');
	await addFabled(page, 'Street Prophet');
	await paneDay(page);
	const day = page.getByTestId('pane-day');
	await expect(day).toBeVisible();

	const use = day.locator('li[data-character="streetprophet"]').getByTestId('day-use-anyone');
	await use.tap();
	// Who uses it: any living player.
	const user = page.getByRole('dialog', { name: /^Who uses Street Prophet\s?\?$/ });
	await user.getByRole('button', { name: /Seat 1/ }).tap();
	// Who dies: the Storyteller picks, from every seat, the user's own included.
	const victim = page.getByRole('dialog', {
		name: /^Who dies by\s+Street Prophet\s+Seat 1\s*\?$/
	});
	await expect(victim.getByRole('button', { name: /Seat 1/ })).toBeVisible();
	await victim.getByRole('button', { name: /Seat 2/ }).tap();
	const confirm = page.getByRole('alertdialog', { name: /^Mark Street Prophet/ });
	await expect(confirm.getByTestId('day-use-on')).toHaveText(/\bSeat 2$/);
	await expect(
		confirm.getByRole('checkbox', { name: 'Seat 2 dies', includeHidden: true })
	).toBeChecked();
	await confirm.screenshot({ path: `test-results/doomsayer-${test.info().project.name}.png` });
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(confirm).toBeHidden();

	// Seat 1 has used it: offered again, but faded (warn, never lock).
	await use.tap();
	await expect(user.getByRole('button', { name: /Seat 1/ })).toHaveAttribute('data-misfit', 'true');
	await expect(user.getByRole('button', { name: /Seat 2/ })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(user).toBeHidden();
	await closePane(page);
	await expect(boardSeat(page, 'Seat 2')).toHaveAccessibleName(/dead/);
	await expect(boardSeat(page, 'Seat 1')).not.toHaveAccessibleName(/dead/);
});

async function walkTo(page: Page, title: string) {
	const strip = walkThrough(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' }).locator('..');
	if (!(await strip.isVisible())) {
		await bank.getByRole('button', { name: /^(Start game|Run Night Order)$/ }).tap();
		const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
		await expect(strip.or(ask)).toBeVisible();
		if (await ask.isVisible())
			await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	}
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	await expect(name).toBeVisible();
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
	await expect(name).toHaveText(title);
}

/** Ends the first night, then the day with no execution, into the second night. */
async function toNightTwo(page: Page) {
	await walkTo(page, 'Dusk');
	const bank = page.getByRole('list', { name: 'Reminder bank' }).locator('..');
	await bank.getByRole('button', { name: 'End night', exact: true }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await closePane(page);
	if (await paneIsSheet(page)) await expect(page.getByTestId('pane-day')).toBeHidden();
	await bank.getByRole('button', { name: 'Execution', exact: true }).tap();
	await chooseExecution(page);
}

test('each Tea Party visitor is shown their number on the Evil visitors card', async ({ page }) => {
	// "If the woken player is marked
	// VISITOR, show them fingers (0, 1, 2, or 3) equaling the number of evil players who are
	// marked either VISITOR or FALSE INFO." The card is Trevor's (2026-12-16).
	test.slow();
	await startGame(page, 'First Round');
	await choose(page, 1, 'Card Counter');
	await choose(page, 2, 'Piano Player');
	await choose(page, 3, 'Apothecary');
	await choose(page, 4, 'Outlaw');
	await addFabled(page, 'Tea Party');
	await toNightTwo(page);
	await putReminder(page, 'Visitor', 1);
	await putReminder(page, 'Visitor', 3);
	await putReminder(page, 'False Info', 2);

	await walkTo(page, 'Tea Party');
	await openWalkStep(page);
	const step = nightStep(page, 'Tea Party');
	await expect(step).toBeVisible();
	// The step's number row is the Tea Party's own card, 0 to 3, not "Your number is".
	const number = step.getByTestId('step-number');
	await expect(number).toContainText('Evil visitors');
	await expect(step).not.toContainText('Your number is');
	await page.screenshot({ path: `test-results/duchess-step-${test.info().project.name}.png` });

	// A Visitor's row shows the true count: one evil visitor, the Apothecary.
	await step
		.getByRole('list', { name: 'Valid information' })
		.getByRole('button', { name: 'Show to player' })
		.first()
		.tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown.locator('h2.title')).toHaveText('Evil visitors');
	await expect(shown.locator('.detail')).toHaveText('1');
	await page.screenshot({ path: `test-results/duchess-card-${test.info().project.name}.png` });
});
