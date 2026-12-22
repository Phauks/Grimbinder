import { closePane } from './players.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { closeBin, putReminder } from './reminder-bank.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

/**
 * Reminders and deaths that change a player's character or alignment offer the change (the
 * `becomes` rule and the Demon's star pass): the Snake Charmer choosing the Demon
 * (https://wiki.bloodontheclocktower.com/Snake_Charmer), the Fang Gu jumping into an Outsider
 * (https://wiki.bloodontheclocktower.com/Fang_Gu) and the Mezepheles's word
 * (https://wiki.bloodontheclocktower.com/Mezepheles).
 */

async function startGame(page: Page) {
	await page.goto('/new');
	await pickScript(page, 'Sects & Violets');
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

async function choose(page: Page, number: number, name: string, offScript = false) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	if (offScript) await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name, exact: true }).tap();
	await closeSheet(page);
}

test("the Snake Charmer's Poisoned on the Demon offers to swap characters and alignments", async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Snake Charmer');
	await choose(page, 2, 'Vigormortis');
	// The Snake Charmer's Poisoned, from the bank.
	await putReminder(page, 'Poisoned', 2);
	const ask = page.getByRole('alertdialog', { name: 'Swap characters and alignments?' });
	await expect(ask.getByTestId('swap-ask')).toContainText(
		/Seat 2\s*New character\s*Snake Charmer\s*New alignment\s*Good/
	);
	await expect(ask.getByTestId('swap-ask')).toContainText(
		/Seat 1\s*New character\s*Vigormortis\s*New alignment\s*Evil/
	);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await closeBin(page);
	const sheet = await openSeat(page, 2);
	await expect(sheet).toContainText(/Townsfolk · Good · Seat 2[\s\S]*Snake Charmer/);
	await closeSheet(page);
	await expect(seatLabelled(page, 'Seat 1: no name, Vigormortis')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 2: no name, Snake Charmer, 1 reminder')).toBeAttached();
});

test('a Fang Gu that kills itself asks which Outsider becomes the evil Fang Gu', async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Fang Gu');
	await choose(page, 2, 'Klutz');
	// The jump: the Fang Gu dies by its own kill instead of the Klutz.
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'The Demon' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Choose the new Fang Gu' });
	await expect(ask.getByRole('radio', { name: /Seat 2/, includeHidden: true })).toBeChecked();
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await closeSheet(page);
	await expect(seatLabelled(page, 'Seat 2: no name, Fang Gu')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 1: no name, Fang Gu')).toHaveAttribute(
		'aria-label',
		/dead/
	);
	const klutz = await openSeat(page, 2);
	await expect(klutz).toContainText(/Demon · Evil · Seat 2[\s\S]*Fang Gu/);
	await closeSheet(page);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('taking off the Mezepheles\'s "Turns Evil" offers to make that player evil', async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Mezepheles', true);
	await choose(page, 2, 'Clockmaker');
	await putReminder(page, 'Turns Evil', 2);
	// Saying the word marks them; they turn evil that night, as the token comes off.
	await expect(page.getByRole('alertdialog', { name: 'Make this player evil?' })).toHaveCount(0);
	const sheet = await openSeat(page, 2);
	await sheet.getByRole('button', { name: 'Actions for Turns Evil' }).tap();
	await page
		.getByRole('dialog', { name: 'Turns Evil' })
		.getByRole('button', { name: 'Remove reminder' })
		.tap();
	const stays = page.getByRole('alertdialog', { name: 'Confirm change?' });
	if (await stays.isVisible()) await stays.getByRole('button', { name: 'Confirm' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Make this player evil?' });
	await expect(ask).toContainText(/Character\s*Clockmaker/);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await expect(sheet).toContainText(/Townsfolk · Evil · Seat 2[\s\S]*Clockmaker/);
});

// https://wiki.bloodontheclocktower.com/Goon: the first player each night to choose the Goon is
// drunk, and the Goon becomes their alignment. Its Drunk on an evil player offers that change.
test("the Goon's Drunk on an evil player offers to make the Goon evil", async ({ page }) => {
	await startGame(page);
	await choose(page, 1, 'Goon', true);
	await choose(page, 2, 'Vigormortis');
	// The Goon's Drunk, from the bank.
	await putReminder(page, 'Drunk', 2);
	const ask = page.getByRole('alertdialog', { name: 'Make this player evil?' });
	await expect(ask).toContainText(/Seat 1\s*Character\s*Goon/);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await closeBin(page);
	await expect(await openSeat(page, 1)).toContainText(/Outsider · Evil · Seat 1[\s\S]*Goon/);
});

async function walkTo(page: Page, title: string) {
	const strip = walkThrough(page);
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeVisible();
	if (!(await strip.isVisible())) {
		await page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: /^(Start game|Run Night Order)$/ })
			.tap();
		const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
		await expect(strip.or(ask)).toBeVisible();
		if (await ask.isVisible())
			await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	}
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	await expect(name).toBeVisible();
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
	await expect(name).toHaveText(title);
	return strip;
}

// https://wiki.bloodontheclocktower.com/Snake_Charmer: the player it chooses, if the Demon,
// swaps characters and alignments with it and is then poisoned; anyone else, nothing happens.
test("the Snake Charmer's step swaps with the Demon it chooses and poisons the old Demon", async ({
	page
}) => {
	test.slow();
	await startGame(page);
	await choose(page, 1, 'Snake Charmer');
	await choose(page, 2, 'Vigormortis');
	await choose(page, 3, 'Clockmaker');
	await walkTo(page, 'Snake Charmer');
	await openWalkStep(page);
	const step = nightStep(page, 'Snake Charmer');
	await expect(step).toBeVisible();
	const swap = step.getByTestId('charm-swap');
	await expect(swap).toContainText('None');
	// Not the Demon: nothing happens.
	await swap.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Chooses a player' })
		.getByRole('button', { name: /Seat 3/ })
		.tap();
	await expect(swap).toContainText('None');
	// The Demon: they swap, in one change.
	await swap.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Chooses a player' })
		.getByRole('button', { name: /Seat 2/ })
		.tap();
	await expect(swap).toContainText('Vigormortis');
	await expect(swap).toContainText('Snake Charmer');
	await expect(
		page.getByRole('alertdialog', { name: 'Swap characters and alignments?' })
	).toHaveCount(0);
	// The new Demon is shown "You are" and the Demon (Trevor, 2026-11-02).
	await swap.getByRole('button', { name: 'Show to player' }).first().tap();
	await expect(page.getByText('You are', { exact: false }).last()).toBeVisible();
	await expect(page.getByText('Vigormortis').last()).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(step).toBeVisible();
	await closePane(page);
	await expect(seatLabelled(page, 'Seat 1: no name, Vigormortis')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 2: no name, Snake Charmer, 1 reminder')).toBeAttached();
	const sheet = await openSeat(page, 2);
	await expect(sheet).toContainText(/Townsfolk · Good · Seat 2[\s\S]*Snake Charmer/);
	await expect(sheet).toContainText('Poisoned');
});
