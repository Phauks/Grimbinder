import { expect, type Locator, type Page } from '@playwright/test';
import { pickNumber } from './number-select.ts';

// Building the bag in steps (Trevor, 2026-12-22): Players (beside the rest in a computer window),
// Characters, Bluffs.

const steps = (page: Page): Locator => page.getByRole('tablist', { name: 'Setup steps' });

const press = (page: Page, on: Locator): Promise<void> =>
	page
		.evaluate(() => navigator.maxTouchPoints > 0)
		.then((touch) => (touch ? on.tap() : on.click()));

/** Opens a step, where the screen has it: a computer window has no Players step. */
export async function openStep(
	page: Page,
	step: 'Players' | 'Characters' | 'Bluffs'
): Promise<void> {
	await expect(page.getByTestId('setup-next')).toBeVisible();
	// Until the app's fonts arrive, a wider stand-in can push the last step into the tabs' ⋯ menu,
	// so a slow machine would find no such tab. Two frames let the tabs fit themselves again.
	await page.evaluate(async () => {
		await document.fonts.ready;
		for (let i = 0; i < 2; i++) await new Promise((done) => requestAnimationFrame(done));
	});
	const tab = steps(page).getByRole('tab', { name: new RegExp(`^${step}`) });
	if (!(await tab.count()) || (await tab.getAttribute('aria-selected')) === 'true') return;
	await press(page, tab);
	await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/** Sets the number of players, then goes on to the characters. */
export async function setPlayers(page: Page, players: number): Promise<void> {
	await openStep(page, 'Players');
	await pickNumber(page, 'Players', players);
	await openStep(page, 'Characters');
}

/** Goes to the last step, whatever is chosen in it, and builds the bag. */
export async function buildBag(page: Page): Promise<void> {
	await openStep(page, 'Characters');
	await openStep(page, 'Bluffs');
	await press(page, page.getByRole('button', { name: 'Build bag' }));
}
