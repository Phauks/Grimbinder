import { paneDay, closePane, closeStep, paneIsSheet } from './players.ts';
import { chooseExecution, startExecution } from './execution.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { pickNumber } from './number-select.ts';
import { addSeat } from './seating.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

// Seats not in play yet (Trevor, 2026-10-31): a Stranger who arrives mid-game sits down at
// the table before the night they join at. The seat is greyed with a "Not in play" pill and
// counts for nothing until the night's "Travellers not in play" step or the Status list puts
// it in play. Only a Stranger sits out (Trevor, 2026-11-02).

async function startGame(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await pickNumber(page, 'Players', 8);
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

const daySheet = (page: Page) => page.getByTestId('pane-day');
const seatSheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');
const endNight = (page: Page) =>
	page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'End night', exact: true });

/** Ends the day with no execution, which starts tonight's night at Dusk. */
async function execution(page: Page) {
	await paneDay(page);
	await startExecution(page);
	await chooseExecution(page);
	await expect(daySheet(page)).toBeHidden();
	await expect(endNight(page)).toBeEnabled();
}

/** End night asks first, then starts the next day and opens its sheet; closed here. */
async function endTheNight(page: Page) {
	await endNight(page).tap();
	const ask = page.getByRole('alertdialog', { name: 'End the night?' });
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(ask).toBeHidden();
	await closePane(page);
	if (await paneIsSheet(page)) await expect(daySheet(page)).toBeHidden();
}

async function aliveCount(page: Page) {
	await paneDay(page);
	await expect(page.getByTestId('alive-count')).toBeVisible();
	const text = await page.getByTestId('alive-count').getAttribute('aria-label');
	await closePane(page);
	if (await paneIsSheet(page)) await expect(daySheet(page)).toBeHidden();
	return text;
}

/** The walk-through under the board, stepped forward to `title`. */
async function walkTo(page: Page, title: string): Promise<Locator> {
	const strip = walkThrough(page);
	await expect(strip).toBeVisible();
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
	await expect(name).toHaveText(title);
	return strip;
}

/** Day 1: a Stranger arrives, sits down between Seat 8 and Seat 1, and is the Vote Snatcher. */
async function thiefArrives(page: Page) {
	await addSeat(page, 'Place between Seat 8 and Seat 1');
	const arrival = page.getByRole('button', { name: /^Seat 9:/ });
	await expect(arrival).toHaveAccessibleName(/not in play/);
	await arrival.tap();
	// Its empty token asks "Add as a Traveller?" (Trevor, 2026-11-02); Not a Stranger goes on
	// to the seat's own character list, which has the Strangers too.
	await seatSheet(page).getByRole('button', { name: 'Add as a Stranger?' }).tap();
	await page
		.getByRole('dialog', { name: 'Add as a Stranger?' })
		.getByRole('button', { name: 'Not a Stranger' })
		.tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 9' })
		.getByRole('button', { name: 'Vote Snatcher, Recommended', exact: true })
		.tap();
	await page.getByRole('dialog', { name: 'Alignment' }).getByRole('button', { name: 'Evil' }).tap();
	return arrival;
}

test('a Stranger added mid-game is not in play until the night brings them in', async ({
	page
}) => {
	await startGame(page);
	await execution(page);
	await endTheNight(page);

	const arrival = await thiefArrives(page);
	// The Status list can put them in play early or take them out.
	await seatSheet(page).getByRole('combobox', { name: 'Status: Not in play' }).tap();
	const status = page.getByRole('listbox');
	await status.getByRole('option', { name: 'Alive', exact: true }).tap();
	await expect(seatSheet(page).getByRole('combobox', { name: 'Status: Alive' })).toBeVisible();
	await seatSheet(page).getByRole('combobox', { name: 'Status: Alive' }).tap();
	await status.getByRole('option', { name: 'Not in play', exact: true }).tap();
	await expect(
		seatSheet(page).getByRole('combobox', { name: 'Status: Not in play' })
	).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(seatSheet(page)).toBeHidden();
	await expect(arrival).toHaveAccessibleName(/Vote Snatcher.*not in play/);
	await expect(arrival.getByTestId('not-in-play')).toHaveText('Not in play');
	// Not counted: 8 alive of 8, not 9.
	expect(await aliveCount(page)).toBe('8 of 8 players alive');

	// Tonight offers to bring them in; the night alone does not.
	await execution(page);
	await expect(arrival).toHaveAccessibleName(/not in play/);
	await walkTo(page, 'Strangers not in play');
	await openWalkStep(page);
	const step = nightStep(page, 'Strangers not in play');
	await expect(step.getByTestId('traveller-joins')).toContainText('Vote Snatcher');
	const alive = step.getByRole('button', { name: 'Alive', exact: true });
	await expect(alive).toHaveAttribute('aria-pressed', 'false');
	await alive.tap();
	await expect(alive).toHaveAttribute('aria-pressed', 'true');
	await closeStep(page, step);
	await expect(arrival).not.toHaveAccessibleName(/not in play/);
	await expect(arrival.getByTestId('not-in-play')).toHaveCount(0);
	await endTheNight(page);
	expect(await aliveCount(page)).toBe('9 of 9 players alive');
});

test('only a Stranger is offered Not in play', async ({ page }) => {
	await startGame(page);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	// The sheet has finished opening (a layer opening closes any list open under it).
	await expect(seatSheet(page).getByRole('button', { name: 'Edit player name' })).toBeVisible();
	await seatSheet(page).getByRole('combobox', { name: 'Status: Alive' }).tap();
	const status = page.getByRole('listbox');
	await expect(status.getByRole('option', { name: 'Alive', exact: true })).toBeVisible();
	await expect(status.getByRole('option', { name: 'Not in play', exact: true })).toHaveCount(0);
});
