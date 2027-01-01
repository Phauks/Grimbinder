import { expect, test, type Locator, type Page } from '@playwright/test';
import { firstNight } from './first-night.ts';
import { checklistRow, nightChecklist } from './night-step.ts';
import { openPane } from './players.ts';

// The Night tab's icon swaps its lists (Trevor, 2026-12-23: "show the night order for the whole
// script, even those not in play", then "just an icon would suffice"; 2026-12-24: the whole script
// always with its night text).

const button = (page: Page) => page.getByTestId('night-list');

/**
 * A row out of the night in full colour, with its badge saying why (Trevor, 2026-12-31: "don't
 * dim character and text, keep at full color").
 */
async function expectFullColour(row: Locator) {
	await expect(row.getByTestId('out-of-night')).toHaveText('Not in play');
	const faint = await row.evaluate((el) =>
		[el, ...el.querySelectorAll('*')].some((part) => getComputedStyle(part).opacity !== '1')
	);
	expect(faint).toBe(false);
}

/** On to the day, with the pane's Night tab open: both nights, to read. */
async function endNight(page: Page) {
	await nightChecklist(page).getByRole('button', { name: 'End night' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await openPane(page, 'Night');
}

test('the icon swaps tonight for the whole script with its night text, and back', async ({
	page
}) => {
	await firstNight(page);
	const list = nightChecklist(page);
	const rows = list.locator('[data-step-row]');
	const icon = button(page);
	await expect(icon).toHaveAccessibleName('Showing who wakes');
	const size = (await icon.boundingBox())!;
	expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(43.5);
	const tonight = await rows.count();
	const count = list.getByTestId('step-count');
	await list.getByRole('checkbox', { name: 'Apothecary done' }).tap();
	await expect(count).toHaveText(`1 of ${tonight}`);

	await icon.tap();
	await expect(icon).toHaveAccessibleName('Showing the whole script');
	const spy = checklistRow(page, 'Peeping Tom');
	await expectFullColour(spy);
	await expect(spy.getByRole('checkbox')).toHaveCount(0);
	// The night's own steps, ticks and count are as they were, and the icon hasn't moved.
	await expect(list.getByRole('checkbox', { name: 'Apothecary done' })).toBeChecked();
	await expect(list.getByRole('checkbox')).toHaveCount(tonight);
	await expect(count).toHaveText(`1 of ${tonight}`);
	expect(await icon.boundingBox()).toEqual(size);
	// The Card Counter comes before the Piano Player on the sheet.
	const names = await rows.evaluateAll((all) => all.map((el) => el.getAttribute('data-step-row')));
	expect(names.indexOf('Card Counter')).toBeGreaterThan(names.indexOf('Apothecary'));
	expect(names.indexOf('Card Counter')).toBeLessThan(names.indexOf('Piano Player'));
	await expect(checklistRow(page, 'Apothecary')).toContainText('pick a player');
	// The list shown is kept on the device; a phone's sheet closes on a reload.
	await page.reload();
	await openPane(page, 'Night');
	await expect(icon).toHaveAccessibleName('Showing the whole script');

	await icon.tap();
	await expect(icon).toHaveAccessibleName('Showing who wakes');
	await expect(rows).toHaveCount(tonight);
	await expect(spy).toHaveCount(0);
});

test('a scrolled list stays where it was as the lists change', async ({ page }) => {
	// Short, so that who wakes is a list to scroll too.
	await page.setViewportSize({ width: page.viewportSize()!.width, height: 520 });
	await firstNight(page);
	await endNight(page);
	const row = page.locator('[data-place="other:deputy"]');
	const place = async () => (await row.boundingBox())!.y;
	await row.evaluate((el) => el.scrollIntoView({ block: 'start' }));
	const before = await place();
	expect(before).toBeLessThan((await button(page).boundingBox())!.y + 100);
	await button(page).tap();
	await expect(page.locator('[data-place="other:peepingtom"]')).toHaveCount(1);
	expect(Math.abs((await place()) - before)).toBeLessThanOrEqual(1);
	await button(page).tap();
	await expect(page.locator('[data-place="other:peepingtom"]')).toHaveCount(0);
	expect(Math.abs((await place()) - before)).toBeLessThanOrEqual(1);
});

// Trevor, 2026-12-28: "Dislike how night toggle button takes up whole row"; he picked "C: One
// night at a time", 2026-12-31.
test('between nights one night shows at a time, the next one first', async ({ page }) => {
	await firstNight(page);
	await endNight(page);
	const nights = page.getByTestId('night-shown');
	const first = nights.getByRole('radio', { name: 'First night' });
	const other = nights.getByRole('radio', { name: 'Other nights' });
	await expect(other).toBeChecked();
	const deputy = page.locator('[data-place="other:deputy"]');
	await expect(deputy).toBeVisible();
	await expect(page.locator('[data-place^="first:"]')).toHaveCount(0);
	// The switch and the icon share one row, each big enough to press.
	const icon = (await button(page).boundingBox())!;
	const box = (await nights.boundingBox())!;
	expect(Math.abs(icon.y + icon.height / 2 - (box.y + box.height / 2))).toBeLessThan(3);
	expect(box.height).toBeGreaterThanOrEqual(43.5);

	await nights.getByText('First night', { exact: true }).tap();
	await expect(first).toBeChecked();
	await expect(page.locator('[data-place="first:pianoplayer"]')).toBeVisible();
	await expect(page.locator('[data-place^="other:"]')).toHaveCount(0);
	// Nothing over the list moved.
	expect(await button(page).boundingBox()).toEqual(icon);
});

test('between nights the icon lists the whole script too', async ({ page }) => {
	await firstNight(page);
	await endNight(page);
	await expect(button(page)).toHaveAccessibleName('Showing who wakes');
	const spy = page.locator('[data-place="other:peepingtom"]');
	const deputy = page.locator('[data-place="other:deputy"]');
	await expect(deputy).toContainText('pick a player');
	await expect(spy).toHaveCount(0);
	await button(page).tap();
	await expectFullColour(spy);
	await expect(deputy).toContainText('pick a player');
	await expect(deputy).not.toContainText('Not in play');
	await button(page).tap();
	await expect(spy).toHaveCount(0);
});
