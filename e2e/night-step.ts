import type { Page } from '@playwright/test';

/**
 * An open night step, the pane's Night tab (Trevor, 2026-11-16). Its title is the night (Trevor, 2026-11-06: "just say" the night, the
 * name is already beneath), so the step is found by the name its row shows.
 */
export const nightStep = (page: Page, name: string) =>
	page
		.getByRole('region', { name: /^(First night|Other nights)$/ })
		.filter({ has: page.locator(`[data-step-name="${name}"]`) });

/**
 * Tonight's walk-through: the strip under the board on a phone, the pane's Night tab beside
 * the board (Trevor, 2026-11-16). On a phone with the step open over it, the step.
 */
export const walkThrough = (page: Page) => page.locator('[data-walk]').last();

/** The walk-through's step name. */
export const walkName = (page: Page) => walkThrough(page).locator('[data-walk-name]');

/** The walk-through's Next, which ticks the step. */
export const walkNext = (page: Page) =>
	walkThrough(page).getByRole('button', { name: 'Next step', exact: true });

/** Opens tonight's step from the strip on a phone; beside the board the pane already shows it. */
export async function openWalkStep(page: Page): Promise<void> {
	// A phone's pane may already be open on it (it follows the walk); a tap would land in it.
	const pane = page.getByRole('region', { name: 'Game', exact: true });
	if (await pane.isVisible()) return;
	const strip = page.getByTestId('night-strip');
	if (!(await strip.isVisible())) return;
	// A click on the button itself: its text names characters, and a tap on a name opens that
	// character instead.
	await strip.locator('button.step').dispatchEvent('click');
	await pane.waitFor();
}
