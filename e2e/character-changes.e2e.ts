import { closePane } from './players.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { closeBin, putReminder } from './reminder-bank.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

/**
 * Reminders and deaths that change a player's character or alignment offer the change (the
 * `becomes` rule and the Beast's star pass): the Rattlesnake Handler choosing the Beast
 *, the Body Hopper jumping into an Outcast
 * and the Tempter's word
 *.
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

async function choose(page: Page, number: number, name: string, offScript = false) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	if (offScript) await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name, exact: true }).tap();
	await closeSheet(page);
}

test("the Rattlesnake Handler's Poisoned on the Beast offers to swap characters and alignments", async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Rattlesnake Handler');
	await choose(page, 2, 'Bone Rancher');
	// The Rattlesnake Handler's Poisoned, from the bank.
	await putReminder(page, 'Poisoned', 2);
	const ask = page.getByRole('alertdialog', { name: 'Swap characters and alignments?' });
	await expect(ask.getByTestId('swap-ask')).toContainText(
		/Seat 2\s*New character\s*Rattlesnake Handler\s*New alignment\s*Good/
	);
	await expect(ask.getByTestId('swap-ask')).toContainText(
		/Seat 1\s*New character\s*Bone Rancher\s*New alignment\s*Evil/
	);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await closeBin(page);
	const sheet = await openSeat(page, 2);
	await expect(sheet).toContainText(/Citizen · Good · Seat 2[\s\S]*Rattlesnake Handler/);
	await closeSheet(page);
	await expect(seatLabelled(page, 'Seat 1: no name, Bone Rancher')).toBeAttached();
	await expect(
		seatLabelled(page, 'Seat 2: no name, Rattlesnake Handler, 1 reminder')
	).toBeAttached();
});

test('a Body Hopper that kills itself asks which Outcast becomes the evil Body Hopper', async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Body Hopper');
	await choose(page, 2, 'Bungler');
	// The jump: the Body Hopper dies by its own kill instead of the Bungler.
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Choose the new Body Hopper' });
	await expect(ask.getByRole('radio', { name: /Seat 2/, includeHidden: true })).toBeChecked();
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await closeSheet(page);
	await expect(seatLabelled(page, 'Seat 2: no name, Body Hopper')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 1: no name, Body Hopper')).toHaveAttribute(
		'aria-label',
		/dead/
	);
	const klutz = await openSeat(page, 2);
	await expect(klutz).toContainText(/Beast · Evil · Seat 2[\s\S]*Body Hopper/);
	await closeSheet(page);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('taking off the Tempter\'s "Turns Evil" offers to make that player evil', async ({ page }) => {
	await startGame(page);
	await choose(page, 1, 'Tempter', true);
	await choose(page, 2, 'Surveyor');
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
	await expect(ask).toContainText(/Character\s*Surveyor/);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await expect(sheet).toContainText(/Citizen · Evil · Seat 2[\s\S]*Surveyor/);
});

// The first player each night to choose the Turncoat is
// drunk, and the Turncoat becomes their alignment. Its Drunk on an evil player offers that change.
test("the Turncoat's Drunk on an evil player offers to make the Turncoat evil", async ({
	page
}) => {
	await startGame(page);
	await choose(page, 1, 'Turncoat', true);
	await choose(page, 2, 'Bone Rancher');
	// The Turncoat's Drunk, from the bank.
	await putReminder(page, 'Drunk', 2);
	const ask = page.getByRole('alertdialog', { name: 'Make this player evil?' });
	await expect(ask).toContainText(/Seat 1\s*Character\s*Turncoat/);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await closeBin(page);
	await expect(await openSeat(page, 1)).toContainText(/Outcast · Evil · Seat 1[\s\S]*Turncoat/);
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

// The player it chooses, if the Beast,
// swaps characters and alignments with it and is then poisoned; anyone else, nothing happens.
test("the Rattlesnake Handler's step swaps with the Beast it chooses and poisons the old Beast", async ({
	page
}) => {
	test.slow();
	await startGame(page);
	await choose(page, 1, 'Rattlesnake Handler');
	await choose(page, 2, 'Bone Rancher');
	await choose(page, 3, 'Surveyor');
	await walkTo(page, 'Rattlesnake Handler');
	await openWalkStep(page);
	const step = nightStep(page, 'Rattlesnake Handler');
	await expect(step).toBeVisible();
	const swap = step.getByTestId('charm-swap');
	await expect(swap).toContainText('None');
	// Not the Beast: nothing happens.
	await swap.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Chooses a player' })
		.getByRole('button', { name: /Seat 3/ })
		.tap();
	await expect(swap).toContainText('None');
	// The Beast: they swap, in one change.
	await swap.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Chooses a player' })
		.getByRole('button', { name: /Seat 2/ })
		.tap();
	await expect(swap).toContainText('Bone Rancher');
	await expect(swap).toContainText('Rattlesnake Handler');
	await expect(
		page.getByRole('alertdialog', { name: 'Swap characters and alignments?' })
	).toHaveCount(0);
	// The new Beast is shown "You are" and the Beast (Trevor, 2026-11-02).
	await swap.getByRole('button', { name: 'Show to player' }).first().tap();
	await expect(page.getByText('You are', { exact: false }).last()).toBeVisible();
	await expect(page.getByText('Bone Rancher').last()).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(step).toBeVisible();
	await closePane(page);
	await expect(seatLabelled(page, 'Seat 1: no name, Bone Rancher')).toBeAttached();
	await expect(
		seatLabelled(page, 'Seat 2: no name, Rattlesnake Handler, 1 reminder')
	).toBeAttached();
	const sheet = await openSeat(page, 2);
	await expect(sheet).toContainText(/Citizen · Good · Seat 2[\s\S]*Rattlesnake Handler/);
	await expect(sheet).toContainText('Poisoned');
});
