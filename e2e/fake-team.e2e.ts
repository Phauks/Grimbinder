import { leaveChecklist, walkThrough } from './night-step.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickNumber } from './number-select.ts';
import { toBoard, chooseScript } from './new-game.ts';

/*
 * The Sceptic's fake evil team (M26b): with the
 * Sceptic in play the Storyteller fakes Henchmen and a Beast. A seat's Fake drop-down sets who it
 * fakes at any time (Trevor, 2026-11-02), the board marks it in the seat's bottom-right pill
 * (Option A), and the night wakes the fake character on that seat.
 */

const seatSheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

async function openSeat(page: Page, number: number) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	await expect(seatSheet(page).getByRole('button', { name: 'Edit player name' })).toBeVisible();
	return seatSheet(page);
}

async function closeSeat(page: Page) {
	await page.keyboard.press('Escape');
	await expect(seatSheet(page)).toBeHidden();
}

async function choose(page: Page, number: number, name: string, offScript = false) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	if (offScript) await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name: new RegExp(`^${name}(,|$)`) }).tap();
	const ask = page.getByRole('dialog', { name: 'Alignment' });
	if (await ask.isVisible().catch(() => false))
		await ask.getByRole('button', { name: 'Good' }).tap();
	await closeSeat(page);
}

async function setFake(page: Page, number: number, name: string) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('combobox', { name: 'Fake' }).tap();
	await page.getByRole('option', { name, exact: true }).tap();
	await closeSeat(page);
}

test('the Storyteller fakes a seat as a Henchman, marked on the board and woken at night (M26b)', async ({
	page
}) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await pickNumber(page, 'Players', 7);
	await toBoard(page);

	// No Sceptic: no Fake row.
	await choose(page, 1, 'Card Counter');
	const sheet = await openSeat(page, 1);
	await expect(sheet.getByTestId('sheet-fake')).toHaveCount(0);
	await closeSeat(page);

	await choose(page, 2, 'Sceptic', true);
	await setFake(page, 1, 'Apothecary');
	const mark = page.getByTestId('pretend-character');
	await expect(mark).toHaveCount(1);
	await expect(mark).toHaveAttribute('title', 'Fake Apothecary');
	await expect(page.getByRole('button', { name: /^Seat 1:.*fake Apothecary/ })).toBeAttached();

	// Changed mid-game, then cleared.
	await setFake(page, 1, 'Outlaw');
	await expect(mark).toHaveAttribute('title', 'Fake Outlaw');
	await setFake(page, 1, 'Apothecary');

	// The first night wakes the fake Apothecary on Seat 1.
	const strip = walkThrough(page);
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: /^(Start game|Run Night Order)$/ })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(strip).toBeVisible();
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== 'Fake Apothecary'; i++) await next.tap();
	await expect(name).toHaveText('Fake Apothecary');

	await setFake(page, 1, 'None');
	await expect(mark).toHaveCount(0);
});
