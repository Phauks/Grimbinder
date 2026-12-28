import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { closePane } from './players.ts';
import { putReminder } from './reminder-bank.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

/**
 * A player marked to act twice wakes again straight after their own step, as a second step
 * of the walk-through (M15c, they act, sleep,
 * then wake to act again), and the step says so.
 */

async function choose(page: Page, number: number, name: string, traveller = false) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await expect(sheet.getByRole('button', { name: 'Edit player name' })).toBeVisible();
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	if (traveller) {
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByPlaceholder('Search name or ability').fill(name);
	}
	// A Stranger of the script's own edition says "Recommended" after its name.
	await picker
		.getByRole('button', { name: new RegExp(`^${name}\\b`) })
		.first()
		.tap();
	await expect(picker).toBeHidden();
	// A Stranger (off the script here) asks for their alignment.
	if (traveller)
		await page
			.getByRole('dialog', { name: 'Alignment' })
			.getByRole('button', { name: 'Good', exact: true })
			.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

async function startNight(page: Page) {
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
	return strip;
}

test('a player who acts twice wakes again for their step', async ({ page }) => {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Apothecary');
	await choose(page, 2, 'Outlaw');
	await choose(page, 3, 'Card Counter');
	await choose(page, 4, 'Coffee Wagon', true);
	await putReminder(page, 'Acts Twice', 1);

	const strip = await startNight(page);
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== 'Apothecary'; i++) await next.tap();
	await expect(name).toHaveText('Apothecary');
	await expect(strip.getByTestId('night-alerts')).toContainText('acts twice tonight');

	await next.tap();
	await expect(name).toHaveText('Apothecary again');
	await expect(strip).toContainText('Seat 1');
	await expect(strip.getByTestId('night-alerts')).toContainText('acts twice tonight');

	// The second wake opens like the first, with its own title.
	await openWalkStep(page);
	await expect(nightStep(page, 'Apothecary again')).toBeVisible();
});

/** Walks to the step named `title` and opens it. */
async function walkTo(page: Page, title: string) {
	const strip = walkThrough(page);
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
	await expect(name).toHaveText(title);
	await openWalkStep(page);
	return nightStep(page, title);
}

async function closeStep(page: Page) {
	await closePane(page);
}

test('the Coffee Wagon shows which effect, and a Stage Manager acting twice has a second Bluffing', async ({
	page
}) => {
	// "They learn which", and a player who acts
	// twice acts twice (Trevor, 2026-12-17: the Stage Manager making two players bluff).
	await page.goto('/new-game');
	await pickScript(page, 'Loose Talk');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Stage Manager');
	await choose(page, 2, 'Bone Rancher');
	await choose(page, 3, 'Surveyor');
	await choose(page, 4, 'Coffee Wagon', true);
	await putReminder(page, 'Acts Twice', 1);
	await putReminder(page, 'Bluffing', 3);
	await startNight(page);

	// One eye: "This character selected you" with the Coffee Wagon's token, then its effect.
	const barista = await walkTo(page, 'Coffee Wagon');
	await barista
		.getByTestId('night-lines')
		.getByRole('button', { name: 'Show to player: Tonight your ability works twice', exact: true })
		.tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown).toHaveAccessibleName('This character selected you: Coffee Wagon');
	await expect(shown.getByRole('img', { name: /Coffee Wagon token/ })).toBeVisible();
	await expect(shown).toContainText('Tonight your ability works twice');
	await page.keyboard.press('Escape');
	await expect(shown).toHaveCount(0);
	await closeStep(page);

	// The second wake has a second Bluffing to place, besides the one on the Surveyor.
	const again = await walkTo(page, 'Stage Manager again');
	await expect(again.getByRole('button', { name: /^Bluffing/ })).toHaveCount(2);
	await expect(again.getByText('Not placed')).toHaveCount(1);
});

test('a drunk Hypnotist can be shown a blank "This player is"', async ({ page }) => {
	// A drunk player's information may be false
	// (Trevor, 2026-12-17: "it should give me a blank choice").
	await page.goto('/new-game');
	await pickScript(page, 'Loose Talk');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Hypnotist');
	await choose(page, 2, 'Bone Rancher');
	await choose(page, 3, 'Heartbreaker');
	await putReminder(page, 'Drunk', 1);
	await startNight(page);

	const dreamer = await walkTo(page, 'Hypnotist');
	await dreamer
		.locator('li[data-reason]', { hasText: 'Any other' })
		.getByRole('button', { name: /^Show to player/ })
		.tap();
	// Nothing filled in: the Storyteller picks both characters, any two.
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	for (const name of ['Surveyor', 'Taxidermist']) {
		await page.getByRole('searchbox', { name: 'Search characters' }).fill(name);
		await page.getByRole('button', { name: new RegExp(`^${name}`) }).tap();
	}
	await confirm.tap();
	await expect(page.locator('[data-testid="show-to-player"][open]')).toHaveAccessibleName(
		'This player is: Surveyor: Taxidermist'
	);
});
