import { expect, test, type Page } from '@playwright/test';
import { choose, openStep, poison, startGame, toNightTwo } from './night-two.ts';

/**
 * A drunk or poisoned player may be given any information, true or false
 *, so their night step offers the false
 * answers too, beside the true one (Trevor, 2026-10-27). Who poisoned them is the step's
 * Status only, not repeated under Valid Information.
 */

test('a poisoned Gravedigger is offered every count, not only the true one', async ({ page }) => {
	await startGame(page);
	await choose(page, 1, 'Gravedigger', true);
	await choose(page, 2, 'Apothecary');
	await choose(page, 3, 'Outlaw');
	await choose(page, 4, 'Card Counter');
	await choose(page, 5, 'Piano Player');
	await toNightTwo(page, 'Seat 4');
	await poison(page, 1);

	const step = await openStep(page, 'Gravedigger');
	const suggested = step.getByTestId('night-suggested');
	// The true count first, then every other count up to the dead players (one: the Card Counter).
	const rows = suggested.getByTestId('answer-options').getByRole('listitem');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toHaveAttribute('data-reason', 'true');
	await expect(rows.nth(0).locator('.option strong')).toHaveText('0');
	await expect(rows.nth(1)).toHaveAttribute('data-reason', 'unreliable');
	await expect(rows.nth(1).locator('.option strong')).toHaveText('1');
	// Why, as the Apothecary's token from the board, its words for a screen reader only.
	await expect(rows.nth(1).getByText('Not reliable')).toHaveClass(/visually-hidden/);
	await expect(rows.nth(1)).toContainText('Poisoned');
	// No "(not reliable)" or "poisoned" words: the player and cause are under Status.
	await expect(suggested).not.toContainText('poisoned');
	await expect(step.getByRole('heading', { name: 'Status', exact: true })).toBeVisible();
	await page.screenshot({ path: `test-results/poisoned-oracle-${test.info().project.name}.png` });
	await rows.nth(1).getByRole('button', { name: 'Show to player' }).tap();
	await expect(page.locator('[data-testid="show-to-player"][open]')).toContainText('1');
});

test('a poisoned Coroner may be shown any other character, on a blank card', async ({ page }) => {
	await startGame(page);
	await choose(page, 1, 'Coroner');
	await choose(page, 2, 'Apothecary');
	await choose(page, 3, 'Outlaw');
	await choose(page, 4, 'Gunfighter');
	await toNightTwo(page, 'Seat 4');
	await poison(page, 1);

	const step = await openStep(page, 'Coroner');
	const rows = step.getByTestId('answer-options').getByRole('listitem');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0).locator('[data-character-id="gunfighter"]').first()).toBeVisible();
	const other = rows.nth(1);
	await expect(other).toContainText('Any other');
	// A blank card, any character free to pick (Trevor, 2026-12-17: "any role that receives
	// multi-faceted information ... needs a blank card"), not a drop-down on the row.
	await expect(other.getByRole('combobox', { name: 'Shown as' })).toHaveCount(0);
	await other.getByRole('button', { name: 'Show to player' }).tap();
	await showBlank(page, ['Barkeep'], 'Barkeep');
	await page.screenshot({
		path: `test-results/poisoned-undertaker-${test.info().project.name}.png`
	});
});

test('a poisoned Barkeep may be shown any character on a blank card', async ({ page }) => {
	await startGame(page);
	await choose(page, 1, 'Barkeep');
	await choose(page, 2, 'Apothecary');
	await choose(page, 3, 'Outlaw');
	await choose(page, 4, 'Gunfighter');
	await poison(page, 1);

	const step = await openStep(page, 'Barkeep');
	// The row itself, not the list item of the whole picker around it.
	const other = step
		.locator('li[data-reason]')
		.filter({ has: page.locator(':scope > .option', { hasText: /^Any other$/ }) });
	await expect(other.getByRole('combobox', { name: 'Shown as' })).toHaveCount(0);
	await other.getByRole('button', { name: 'Show to player' }).tap();
	// Any character, even one not a Citizen: false information is the Storyteller's to pick.
	await showBlank(page, ['Railroad Tycoon'], 'Railroad Tycoon');
});

/** Picks `names` on the blank card that is open, then checks the player is shown `shown`. */
async function showBlank(page: Page, names: string[], shown: string) {
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	for (const name of names) {
		await page.getByRole('searchbox', { name: 'Search characters' }).fill(name);
		await page.getByRole('button', { name: new RegExp(`^${name}`) }).tap();
	}
	await confirm.tap();
	await expect(page.locator('[data-testid="show-to-player"][open]')).toContainText(shown);
}
