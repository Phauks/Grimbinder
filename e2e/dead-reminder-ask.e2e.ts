import { expect, test } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { boardSeat, deadToast, heldAction, tapToSeat, undoDead } from './reminder-bank.ts';

/**
 * A Demon's "Dead" put on a living player marks them dead at once, with Undo (ReminderAsk.svelte;
 * Trevor, 2026-12-22, "C: The Demon's Dead reminder does it").
 */
test('a Dead reminder tapped onto a seat marks the player dead, and Undo brings them back', async ({
	page
}) => {
	// https://wiki.bloodontheclocktower.com/Vortox: each night*, the Vortox chooses a player
	// and they die.
	await page.goto('/new');
	await pickScript(page, 'Sects & Violets');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Vortox', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	const bank = page.getByRole('list', { name: 'Reminder bank' });
	for (const seat of [3, 2]) {
		await tapToSeat(page, bank.getByRole('button', { name: 'Dead reminder' }).first(), seat);
		await expect(boardSeat(page, seat)).toHaveAttribute('aria-label', /dead/);
		await expect(page.getByRole('alertdialog')).toHaveCount(0);
		await expect(deadToast(page, seat)).toContainText('Vortox');
		if (seat === 3) {
			await undoDead(page, seat);
			await expect(boardSeat(page, seat)).not.toHaveAttribute('aria-label', /dead/);
			// Back to the bank, for the next seat.
			await page
				.locator('.chip-slot[data-seat="3"]')
				.getByRole('button', { name: 'Dead reminder' })
				.tap();
			await heldAction(page, 'Remove reminder');
		}
	}
});
