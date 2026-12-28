import { chooseExecution } from './execution.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

/**
 * The Pretender's night step sells the Beast they believe they are (Trevor, 2026-10-29): fake
 * Henchmen, a decoy Pretender, and on later nights the believed Beast's text, whom the Pretender
 * chose for the real Beast, and the decoy.
 */

async function startGame(page: Page) {
	await page.goto('/new-game');
	await pickScript(page, 'Bad Blood');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

async function closeSheet(page: Page) {
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toBeHidden();
}

async function choose(page: Page, number: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: `Character for Seat ${number}` })
		.getByRole('button', { name, exact: true })
		.tap();
	await closeSheet(page);
}

const bank = (page: Page, name: string) =>
	page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name, exact: true });

/** The walk-through under the board, moved to the step named `title`. */
async function openStep(page: Page, title: string) {
	const strip = walkThrough(page);
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeVisible();
	if (!(await strip.isVisible())) {
		const start = page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: /^(Start game|Run Night Order|Execution)$/ });
		const day = (await start.getAttribute('aria-label')) === 'Execution';
		await start.tap();
		if (day) await chooseExecution(page);
		const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
		await expect(strip.or(ask)).toBeVisible();
		if (await ask.isVisible())
			await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	}
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	await expect(name).toBeVisible();
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++)
		await strip.getByRole('button', { name: 'Next step' }).tap();
	await expect(name).toHaveText(title);
	// At its count: the step's name opens the character on a tablet.
	await openWalkStep(page);
	const dialog = nightStep(page, title);
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Picks seats in the step's seat chooser, then closes it if it stays open. */
async function pickSeats(page: Page, title: string, numbers: number[], stays: boolean) {
	const chooser = page.getByRole('dialog', { name: title });
	for (const n of numbers)
		await chooser.getByRole('button', { name: new RegExp(`^${n}\\b`) }).tap();
	if (stays) await chooser.getByRole('button', { name: 'Close' }).tap();
	await expect(chooser).toBeHidden();
}

const row = (step: Locator, key: string) => step.locator(`[data-row="${key}"]`);

test('the Pretender is shown fake Henchmen and a decoy Pretender, kept for later nights', async ({
	page
}) => {
	test.slow();
	await startGame(page);
	await choose(page, 1, 'Pretender');
	await choose(page, 2, 'Patient One');
	await choose(page, 3, 'Cattle Rustler');

	const step = await openStep(page, 'Pretender');
	await expect(step.getByRole('heading', { name: 'Sell the Beast' })).toBeVisible();
	// Nothing to show until players are chosen.
	await expect(
		row(step, 'minions').getByRole('button', { name: 'Show to player: These are your Henchmen' })
	).toBeDisabled();
	await row(step, 'minions').getByRole('button', { name: 'Choose' }).tap();
	await pickSeats(page, 'These are your Henchmen', [4, 5], true);
	await expect(row(step, 'minions')).toContainText('Seat 4');
	await expect(row(step, 'minions')).toContainText('Seat 5');

	// The decoy: another player the Pretender is told is the Pretender.
	await row(step, 'decoy').getByRole('button', { name: 'Choose' }).tap();
	await pickSeats(page, 'This player is', [6], false);
	await expect(row(step, 'decoy')).toContainText('Seat 6');
	await row(step, 'decoy').getByRole('button', { name: 'Show to player: This player is' }).tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown.getByRole('heading')).toHaveText('This player is');
	await expect(shown).toContainText('Pretender');
	await shown.getByRole('button', { name: 'Close' }).tap();
	await expect(step).toBeVisible();
	await page.keyboard.press('Escape');

	// Night 2: the Patient One's own text, and the decoy kept from the first night.
	await bank(page, 'End night').tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(page.getByTestId('pane-day')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(walkThrough(page)).toBeHidden();
	const later = await openStep(page, 'Pretender');
	await expect(later.getByRole('heading', { name: /^As the/ })).toContainText('Patient One');
	await expect(later.getByTestId('believed-demon-text')).toBeVisible();
	await expect(row(later, 'demon-wake')).toContainText('Seat 1');
	await expect(row(later, 'decoy')).toContainText('Seat 6');
	await row(later, 'decoy').getByRole('button', { name: 'Choose' }).tap();
	await pickSeats(page, 'The decoy chose', [7], true);
	await expect(row(later, 'decoy')).toContainText('Seat 7');
});
