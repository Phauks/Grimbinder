import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

/**
 * The Pathfinder's "1 Citizen is evil" (M22,
 *): Start game warns while no Citizen
 * is evil, and the first night opens with Starting alignment, which picks one and shows them
 * that they are evil (players know their own alignment,
 *). Warn, never lock.
 */

async function newBoard(page: Page) {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

async function choose(page: Page, number: number, name: string, offScript = false) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await expect(sheet.getByRole('button', { name: 'Edit player name' })).toBeVisible();
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
	if (offScript) await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name, exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

test('the Pathfinder asks for an evil Citizen and tells them', async ({ page }) => {
	test.slow();
	await newBoard(page);
	await choose(page, 1, 'Pathfinder', true);
	await choose(page, 2, 'Card Counter');
	await choose(page, 3, 'Outlaw');
	await choose(page, 4, 'Apothecary');

	// Start game warns: no Citizen is evil yet. Confirm starts anyway.
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'Start game' })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(ask.getByTestId('alignments-left')).toContainText('1 Citizen is evil');
	await page.screenshot({
		path: `test-results/bounty-hunter-start-${test.info().project.name}.png`
	});
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();

	// The first night: Starting alignment, right after Dusk.
	const strip = walkThrough(page);
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	await expect(name).toBeVisible();
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 5 && (await name.textContent()) !== 'Starting alignment'; i++)
		await next.tap();
	await expect(name).toHaveText('Starting alignment');
	await openWalkStep(page);
	const step = nightStep(page, 'Starting alignment');
	const tasks = step.getByTestId('setup-alignment');
	await expect(tasks).toContainText('None');

	await tasks.getByRole('button', { name: 'Choose', exact: true }).tap();
	await page
		.getByRole('dialog', { name: 'Make evil' })
		.getByRole('button', { name: /Card Counter/ })
		.tap();
	await expect(tasks.locator('[data-character-id="cardcounter"]').first()).toBeVisible();
	await expect(tasks).not.toContainText('None');
	await page.screenshot({
		path: `test-results/bounty-hunter-step-${test.info().project.name}.png`
	});

	await tasks.getByRole('button', { name: 'Show to player' }).tap();
	await expect(page.locator('[data-testid="show-to-player"][open]')).toContainText('You are');
});
