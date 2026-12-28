import { expect, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { nightChecklist } from './night-step.ts';
import { pickNumber } from './number-select.ts';
import { openPane } from './players.ts';
import { tapStartGame } from './start-game.ts';

export const seat = (page: Page, number: number) =>
	page.locator(`[data-testid="seat"][aria-label^="Seat ${number}:"]`);

export const seatSheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

/** The first night with an Apothecary, a Deputy (who sleeps tonight) and a Piano Player. */
export async function firstNight(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await pickNumber(page, 'Players', 7);
	await toBoard(page);
	const sheet = seatSheet(page);
	for (const [number, name] of [
		[1, 'Apothecary'],
		[2, 'Deputy'],
		[3, 'Piano Player']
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
