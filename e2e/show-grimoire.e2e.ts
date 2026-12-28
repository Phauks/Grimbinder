import { closePane, openPane, paneIsSheet } from './players.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

/**
 * The Peeping Tom sees the Grimoire each night, so its night
 * step shows the board to that player clean: no reminder bank, no night order, and nothing in
 * the bar over it but the X, which goes back to the step, and seats laid out as with the night
 * order closed (Trevor, 2026-10-30).
 */

async function startGame(page: Page) {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

async function choose(page: Page, number: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	await picker.getByRole('button', { name, exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

async function openStep(page: Page, title: string) {
	const strip = walkThrough(page);
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: /^(Start game|Run Night Order)$/ })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	await expect(name).toBeVisible();
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
	await expect(name).toHaveText(title);
	await openWalkStep(page);
	const dialog = nightStep(page, title);
	await expect(dialog).toBeVisible();
	return dialog;
}

test('the Peeping Tom is shown the Grimoire with nothing but the X over it', async ({ page }) => {
	await startGame(page);
	await choose(page, 1, 'Peeping Tom');
	await choose(page, 2, 'Outlaw');
	// The Storyteller's usual board: the reminder bank open, the night order closed.
	const seat = page.getByTestId('seat').nth(4);
	const usual = await seat.boundingBox();
	const step = await openStep(page, 'Peeping Tom');
	const sheet = await paneIsSheet(page);

	await step.getByRole('button', { name: 'Show the Binder' }).tap();
	if (sheet) await expect(step).toBeHidden();
	const toolbar = page.getByRole('toolbar', { name: 'Binder' });
	await expect(toolbar.getByRole('button')).toHaveCount(1);
	await expect(walkThrough(page)).toBeHidden();
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeHidden();
	await expect(page.getByTestId('seat')).toHaveCount(8);
	await expect(page.getByTestId('seat').first()).toBeVisible();
	// Laid out as on that usual board, not drawn in for the night order (Trevor, 2026-10-30).
	await expect.poll(() => seat.boundingBox()).toEqual(usual);

	await toolbar.getByRole('button', { name: 'Close' }).tap();
	await expect(nightStep(page, 'Peeping Tom')).toBeVisible();
	// The bar has its controls back, under the step (which hides them from the accessibility tree).
	await expect(page.locator('[role="toolbar"] button[aria-label="Info tokens"]')).toBeAttached();
});

/** Chooses the Beast's bluffs in the pane's Bluffs view, then goes back to the board. */
async function chooseBluffs(page: Page, names: string[]) {
	const bluffs = (await openPane(page, 'Bluffs')).getByTestId('pane-bluffs');
	await bluffs.getByRole('button', { name: 'Choose the Beast bluffs' }).tap();
	const list = page.getByRole('group', { name: 'Bluff characters' });
	for (const name of names)
		await list.getByRole('button', { name: new RegExp(`^${name}(, .*)?$`) }).tap();
	await bluffs.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(bluffs.getByTestId('bluff-set')).toContainText(names[0]);
	await closePane(page);
}

test("the Grimoire shown to the Peeping Tom has the Beast's bluffs in the bank's place", async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Peeping Tom');
	await choose(page, 2, 'Outlaw');
	await chooseBluffs(page, ['Card Counter', 'Deputy', 'Folk Hero']);
	// The pane has just closed and the board may still be settling: measure the bank once it stays put.
	const bankList = page.getByRole('list', { name: 'Reminder bank' });
	let bank = (await bankList.boundingBox())!;
	await expect
		.poll(async () => {
			const before = bank;
			bank = (await bankList.boundingBox())!;
			return [bank.y - before.y, bank.height - before.height];
		})
		.toEqual([0, 0]);
	// Not on the Storyteller's own board, which has the pane's Bluffs view.
	await expect(page.getByTestId('shown-bluffs')).toHaveCount(0);

	const step = await openStep(page, 'Peeping Tom');
	await step.getByRole('button', { name: 'Show the Binder' }).tap();
	// Trevor, 2026-12-13 (option A): in the bank's frame and place, under its caption.
	const strip = page.getByTestId('shown-bluffs').getByRole('list', { name: 'Beast bluffs' });
	await expect(strip).toBeVisible();
	await expect(page.getByTestId('shown-bluffs')).toContainText('Beast bluffs');
	for (const name of ['Card Counter', 'Deputy', 'Folk Hero'])
		await expect(
			strip.getByRole('img', { name: new RegExp(`^${name} token`) }).first()
		).toBeVisible();
	await expect
		.poll(async () => {
			const box = (await strip.boundingBox())!;
			return Math.max(Math.abs(box.y - bank.y), Math.abs(box.height - bank.height));
		})
		.toBeLessThan(2);
	// Only to look at: no handle bar to pull it up.
	await expect(page.getByTestId('shown-bluffs').getByRole('button')).toHaveCount(0);

	await page.getByRole('toolbar', { name: 'Binder' }).getByRole('button', { name: 'Close' }).tap();
	await expect(page.getByTestId('shown-bluffs')).toHaveCount(0);
});

test('a step whose player does not see the Grimoire does not offer it', async ({ page }) => {
	await startGame(page);
	await choose(page, 1, 'Apothecary');
	await choose(page, 2, 'Outlaw');
	const step = await openStep(page, 'Apothecary');
	await expect(step.getByRole('button', { name: 'Show the Binder' })).toHaveCount(0);
});
