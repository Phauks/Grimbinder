import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { heldAction, putReminder } from './reminder-bank.ts';
import { paneButton } from './players.ts';

/**
 * The Body Hopper jumping into an Outcast: the
 * old Body Hopper dies but the Beast lives on, so it is no game end. Trevor's report
 * (2026-10-27): the jump asked to end the game, and after the game was reopened the Fang
 * Gu's "Dead" stopped asking to mark the player dead.
 */

async function startGame(page: Page) {
	await page.goto('/new-game');
	await pickScript(page, 'Loose Talk');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

const seatLabelled = (page: Page, start: string) =>
	page.locator(`[data-testid="seat"][aria-label^="${start}"]`);

async function closeSheet(page: Page) {
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toBeHidden();
}

async function openSeat(page: Page, number: number) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await expect(sheet.getByRole('button', { name: 'Edit player name' })).toBeVisible();
	return sheet;
}

async function choose(page: Page, number: number, name: string) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: `Character for Seat ${number}` })
		.getByRole('button', { name, exact: true })
		.tap();
	await closeSheet(page);
}

/** Puts one of the Body Hopper's reminders on a seat, from the bank. */
async function addFangGu(page: Page, number: number, label: string) {
	await putReminder(page, label, number);
}

/**
 * The Body Hopper's one Dead token, taken off the seat it is on (back to the bank) and then onto the next
 * seat, so placing it asks again.
 */
async function moveDead(page: Page, from: number, to: number) {
	await page
		.locator(`.chip-slot[data-seat="${from}"]`)
		.getByRole('button', { name: 'Dead reminder' })
		.tap();
	await heldAction(page, 'Remove reminder');
	const stays = page.getByRole('alertdialog', { name: 'Confirm change?' });
	if (await stays.isVisible()) await stays.getByRole('button', { name: 'Confirm' }).tap();
	await page.keyboard.press('Escape');
	await page.keyboard.press('Escape');
	await addFangGu(page, to, 'Dead');
	// The old Body Hopper is dead, so placing its reminder asks first (Trevor, 2026-10-20).
	const place = page.getByRole('alertdialog', { name: /^Place Dead/ });
	if (await place.isVisible())
		await place.getByRole('button', { name: 'Confirm', exact: true }).tap();
}

test('a Body Hopper jumping into an Outcast is no game end, and its Dead still kills', async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Body Hopper');
	await choose(page, 2, 'Bungler');

	// The jump: "Once" then "Dead" on the Body Hopper, which dies instead of the Bungler.
	await addFangGu(page, 1, 'Once');
	await page.keyboard.press('Escape');
	await closeSheet(page);
	await addFangGu(page, 1, 'Dead');
	await expect(seatLabelled(page, 'Seat 1:')).toHaveAttribute('aria-label', /dead/);
	// It asks who becomes the Body Hopper (character-changes.e2e.ts); not yet here.
	await page
		.getByRole('alertdialog', { name: 'Choose the new Body Hopper' })
		.getByRole('button', { name: 'Cancel', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await closeSheet(page);
	await expect(page.getByRole('alertdialog', { name: 'End game?' })).toHaveCount(0);

	// The Bungler dies too, before becoming the Body Hopper: nobody is left to jump into, so the
	// game end asks. Confirmed, then reopened, it doesn't ask again straight away.
	await moveDead(page, 1, 2);
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();
	await page.keyboard.press('Escape');
	await closeSheet(page);
	await paneButton(page, 'Session', 'Reopen game');
	await page
		.getByRole('alertdialog', { name: 'Reopen game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(page.getByTestId('game-over')).toHaveCount(0);
	await expect(end).toHaveCount(0);

	// The Body Hopper's next "Dead" still marks who it is on.
	await moveDead(page, 2, 3);
	await expect(seatLabelled(page, 'Seat 3:')).toHaveAttribute('aria-label', /dead/);
	await expect(end).toHaveCount(0);
});
