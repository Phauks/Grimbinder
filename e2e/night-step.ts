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

/** Tonight's checklist, what the pane's Night tab opens on (Trevor, 2026-12-22). */
export const nightChecklist = (page: Page) => page.getByTestId('night-checklist');

/** A step's row on the checklist, by the step's name. */
export const checklistRow = (page: Page, name: string) =>
	nightChecklist(page).locator(`[data-step-row="${name}"]`);

/**
 * Beside the board, from tonight's checklist to its first step, Dusk, to walk on from with Next;
 * on a phone, whose strip is already there, or with a step open, nothing. False on a night that
 * wakes no one: its checklist is empty, with only End night to tap.
 */
export async function leaveChecklist(page: Page): Promise<boolean> {
	await walkThrough(page).waitFor();
	const list = nightChecklist(page);
	if (!(await list.isVisible())) return true;
	const row = list.locator('[data-step-row]').first();
	if (!(await row.isVisible())) return false;
	// The band opens the step; the ring opens the character.
	await row.locator('button.main').tap();
	const back = walkThrough(page).getByRole('button', { name: 'Previous step', exact: true });
	while (await back.isEnabled()) await back.tap();
	return true;
}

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
