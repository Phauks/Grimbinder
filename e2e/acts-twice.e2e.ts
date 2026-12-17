import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { putReminder } from './reminder-bank.ts';
import { nightStep, walkThrough, openWalkStep } from './night-step.ts';

/**
 * A player marked to act twice wakes again straight after their own step, as a second step
 * of the walk-through (M15c, https://wiki.bloodontheclocktower.com/Barista: they act, sleep,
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
	// A Traveller of the script's own edition says "Recommended" after its name.
	await picker
		.getByRole('button', { name: new RegExp(`^${name}\\b`) })
		.first()
		.tap();
	await expect(picker).toBeHidden();
	// A Traveller (off the script here) asks for their alignment.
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
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Poisoner');
	await choose(page, 2, 'Imp');
	await choose(page, 3, 'Chef');
	await choose(page, 4, 'Barista', true);
	await putReminder(page, 'Acts Twice', 1);

	const strip = await startNight(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== 'Poisoner'; i++) await next.tap();
	await expect(name).toHaveText('Poisoner');
	await expect(strip.getByTestId('night-alerts')).toContainText('acts twice tonight');

	await next.tap();
	await expect(name).toHaveText('Poisoner again');
	await expect(strip).toContainText('Seat 1');
	await expect(strip.getByTestId('night-alerts')).toContainText('acts twice tonight');

	// The second wake opens like the first, with its own title.
	await openWalkStep(page);
	await expect(nightStep(page, 'Poisoner again')).toBeVisible();
});

/** Walks to the step named `title` and opens it. */
async function walkTo(page: Page, title: string) {
	const strip = walkThrough(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
	await expect(name).toHaveText(title);
	await openWalkStep(page);
	return nightStep(page, title);
}

async function closeStep(page: Page) {
	const game = page.getByRole('dialog', { name: 'Game' });
	if (await game.isVisible()) {
		await page.keyboard.press('Escape');
		await expect(game).toBeHidden();
	}
}

test('the Barista shows which effect, and a Cerenovus acting twice has a second Mad', async ({
	page
}) => {
	// https://wiki.bloodontheclocktower.com/Barista: "They learn which", and a player who acts
	// twice acts twice (Trevor, 2026-12-17: the Cerenovus making two players mad).
	await page.goto('/new');
	await pickScript(page, 'Sects & Violets');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Cerenovus');
	await choose(page, 2, 'Vigormortis');
	await choose(page, 3, 'Clockmaker');
	await choose(page, 4, 'Barista', true);
	await putReminder(page, 'Acts Twice', 1);
	await putReminder(page, 'Mad', 3);
	await startNight(page);

	// One eye: "This character selected you" with the Barista's token, then its effect.
	const barista = await walkTo(page, 'Barista');
	await barista
		.getByTestId('night-lines')
		.getByRole('button', { name: 'Show to player: Your ability works twice', exact: true })
		.tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown).toHaveAccessibleName('This character selected you: Barista');
	await expect(shown.getByRole('img', { name: /Barista token/ })).toBeVisible();
	await expect(shown).toContainText('Your ability works twice');
	await page.keyboard.press('Escape');
	await expect(shown).toHaveCount(0);
	await closeStep(page);

	// The second wake has a second Mad to place, besides the one on the Clockmaker.
	const again = await walkTo(page, 'Cerenovus again');
	await expect(again.getByRole('button', { name: /^Mad/ })).toHaveCount(2);
	await expect(again.getByText('Not placed')).toHaveCount(1);
});

test('a drunk Dreamer can be shown a blank "This player is"', async ({ page }) => {
	// https://wiki.bloodontheclocktower.com/Glossary: a drunk player's information may be false
	// (Trevor, 2026-12-17: "it should give me a blank choice").
	await page.goto('/new');
	await pickScript(page, 'Sects & Violets');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Dreamer');
	await choose(page, 2, 'Vigormortis');
	await choose(page, 3, 'Sweetheart');
	await putReminder(page, 'Drunk', 1);
	await startNight(page);

	const dreamer = await walkTo(page, 'Dreamer');
	await dreamer
		.locator('li[data-reason]', { hasText: 'Any other' })
		.getByRole('button', { name: /^Show to player/ })
		.tap();
	// Nothing filled in: the Storyteller picks both characters, any two.
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	for (const name of ['Clockmaker', 'Pit-Hag']) {
		await page.getByRole('searchbox', { name: 'Search characters' }).fill(name);
		await page.getByRole('button', { name: new RegExp(`^${name}`) }).tap();
	}
	await confirm.tap();
	await expect(page.locator('[data-testid="show-to-player"][open]')).toHaveAccessibleName(
		'This player is: Clockmaker: Pit-Hag'
	);
});
