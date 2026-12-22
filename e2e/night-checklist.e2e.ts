import { expect, test, type Page } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { checklistRow, nightChecklist, nightStep } from './night-step.ts';
import { pickNumber } from './number-select.ts';
import { openPane, paneIsSheet } from './players.ts';
import { tapStartGame } from './start-game.ts';

// Tonight as a checklist, what the pane's Night tab opens on (Trevor, 2026-12-22, "A: Checklist
// first": "Tick each character off, tap a token to place it, tap a row for the full step").

const seat = (page: Page, number: number) =>
	page.locator(`[data-testid="seat"][aria-label^="Seat ${number}:"]`);

/** The first night with a Poisoner, a Monk (who sleeps tonight) and an Empath. */
async function firstNight(page: Page) {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await pickNumber(page, 'Players', 7);
	await toBoard(page);
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	for (const [number, name] of [
		[1, 'Poisoner'],
		[2, 'Monk'],
		[3, 'Empath']
	] as const) {
		await seat(page, number).tap();
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name: new RegExp(`^${name}(, Recommended)?$`) })
			.tap();
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
	}
	await tapStartGame(
		page,
		page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: 'Start game', exact: true })
	);
	await openPane(page, 'Night');
	await expect(nightChecklist(page)).toBeVisible();
}

test('the night opens as a checklist to tick off', async ({ page }) => {
	await firstNight(page);
	const list = nightChecklist(page);
	const tick = (name: string) => list.getByRole('checkbox', { name: `${name} done` });
	// Only who wakes tonight, and never Dusk or Dawn.
	await expect(checklistRow(page, 'Poisoner')).toContainText('Seat 1');
	await expect(checklistRow(page, 'Empath')).toContainText('Seat 3');
	for (const name of ['Monk', 'Dusk', 'Dawn'])
		await expect(checklistRow(page, name)).toHaveCount(0);

	const total = await list.locator('[data-step-row]').count();
	await expect(list.getByTestId('step-count')).toHaveText(`0 of ${total}`);
	const row = (await checklistRow(page, 'Empath').boundingBox())!;
	const box = (await tick('Poisoner').boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
	await tick('Poisoner').tap();
	await expect(tick('Poisoner')).toBeChecked();
	await expect(list.getByTestId('step-count')).toHaveText(`1 of ${total}`);
	// Ticking moves nothing.
	expect(await checklistRow(page, 'Empath').boundingBox()).toEqual(row);
	await tick('Poisoner').tap();
	await expect(tick('Poisoner')).not.toBeChecked();
	await expect(list.getByTestId('step-count')).toHaveText(`0 of ${total}`);

	await list.getByRole('button', { name: 'End night' }).tap();
	await expect(page.getByRole('alertdialog', { name: 'End the night?' })).toBeVisible();
});

test("a checklist row's token goes on the board without opening the step", async ({ page }) => {
	await firstNight(page);
	await checklistRow(page, 'Poisoner').getByRole('button', { name: 'Poisoned token' }).tap();
	await expect(page.getByTestId('reminder-in-hand')).toBeVisible();
	// A phone's sheet gives way to the board, and comes back once the token is down.
	if (await paneIsSheet(page)) await expect(nightChecklist(page)).toBeHidden();
	await seat(page, 3).tap();
	await expect(seat(page, 3)).toHaveAttribute('aria-label', /Empath, 1 reminder/);
	await expect(nightChecklist(page)).toBeVisible();
});

test('a checklist row opens the step, and its X goes back to the list', async ({ page }) => {
	await firstNight(page);
	await checklistRow(page, 'Empath').locator('button.main').tap();
	const step = nightStep(page, 'Empath');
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
	const row = checklistRow(page, 'Poisoner');
	const name = row.getByText('Poisoner', { exact: true });
	const player = row.getByTestId('player-badge');
	await expect(player).toHaveText('Seat 1');
	const [above, below] = [(await name.boundingBox())!, (await player.boundingBox())!];
	expect(below.y).toBeGreaterThanOrEqual(above.y + above.height / 2);
	for (const text of [name, player])
		expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
