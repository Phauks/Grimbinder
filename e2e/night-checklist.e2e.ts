import { expect, test } from '@playwright/test';
import { firstNight, seat } from './first-night.ts';
import { checklistRow, nightChecklist, nightStep } from './night-step.ts';
import { paneIsSheet } from './players.ts';

// Tonight as a checklist, what the pane's Night tab opens on (Trevor, 2026-12-22, "A: Checklist
// first": "Tick each character off, tap a token to place it, tap a row for the full step").

test('the night opens as a checklist to tick off', async ({ page }) => {
	await firstNight(page);
	const list = nightChecklist(page);
	// Which night it is, as plain words (Trevor, 2026-12-23: a drop-down there "will just confuse").
	await expect(list.getByRole('heading', { name: 'Night 1', exact: true })).toBeVisible();
	await expect(list.getByRole('combobox')).toHaveCount(0);
	const tick = (name: string) => list.getByRole('checkbox', { name: `${name} done` });
	// Only who wakes tonight, and never Dusk or Dawn.
	await expect(checklistRow(page, 'Apothecary')).toContainText('Seat 1');
	await expect(checklistRow(page, 'Piano Player')).toContainText('Seat 3');
	for (const name of ['Deputy', 'Dusk', 'Dawn'])
		await expect(checklistRow(page, name)).toHaveCount(0);

	const total = await list.locator('[data-step-row]').count();
	await expect(list.getByTestId('step-count')).toHaveText(`0 of ${total}`);
	const row = (await checklistRow(page, 'Piano Player').boundingBox())!;
	const box = (await tick('Apothecary').boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
	await tick('Apothecary').tap();
	await expect(tick('Apothecary')).toBeChecked();
	await expect(list.getByTestId('step-count')).toHaveText(`1 of ${total}`);
	// Ticking moves nothing.
	expect(await checklistRow(page, 'Piano Player').boundingBox()).toEqual(row);
	await tick('Apothecary').tap();
	await expect(tick('Apothecary')).not.toBeChecked();
	await expect(list.getByTestId('step-count')).toHaveText(`0 of ${total}`);

	await list.getByRole('button', { name: 'End night' }).tap();
	await expect(page.getByRole('alertdialog', { name: 'End the night?' })).toBeVisible();
});

test("a checklist row's token goes on the board without opening the step", async ({ page }) => {
	await firstNight(page);
	await checklistRow(page, 'Apothecary').getByRole('button', { name: 'Poisoned token' }).tap();
	await expect(page.getByTestId('reminder-in-hand')).toBeVisible();
	// A phone's sheet gives way to the board, and comes back once the token is down.
	if (await paneIsSheet(page)) await expect(nightChecklist(page)).toBeHidden();
	await seat(page, 3).tap();
	await expect(seat(page, 3)).toHaveAttribute('aria-label', /Piano Player, 1 reminder/);
	await expect(nightChecklist(page)).toBeVisible();
});

test('a checklist row opens the step, and its X goes back to the list', async ({ page }) => {
	await firstNight(page);
	await checklistRow(page, 'Piano Player').locator('button.main').tap();
	const step = nightStep(page, 'Piano Player');
	await expect(step).toBeVisible();
	await expect(nightChecklist(page)).toHaveCount(0);
	// The open step survives a reload.
	await page.reload();
	await expect(step).toBeVisible();
	await step.getByRole('button', { name: 'All steps' }).tap();
	await expect(nightChecklist(page)).toBeVisible();
	await expect(step).toHaveCount(0);
});

test('on a small laptop the player goes under the character, and no name is cut', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await firstNight(page);
	const row = checklistRow(page, 'Apothecary');
	const name = row.getByText('Apothecary', { exact: true });
	const player = row.getByTestId('player-badge');
	await expect(player).toHaveText('Seat 1');
	const [above, below] = [(await name.boundingBox())!, (await player.boundingBox())!];
	expect(below.y).toBeGreaterThanOrEqual(above.y + above.height / 2);
	for (const text of [name, player])
		expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
