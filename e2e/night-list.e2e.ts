import { expect, test, type Page } from '@playwright/test';
import { firstNight } from './first-night.ts';
import { checklistRow, nightChecklist } from './night-step.ts';
import { openPane } from './players.ts';

// The Night tab's icon steps through its lists (Trevor, 2026-12-23: "show the night order for the
// whole script, even those not in play", then "just an icon would suffice").

const button = (page: Page) => page.getByTestId('night-list');

test('the icon steps from tonight to the whole script, its text, and back', async ({ page }) => {
	await firstNight(page);
	const list = nightChecklist(page);
	const rows = list.locator('[data-step-row]');
	const icon = button(page);
	await expect(icon).toHaveAccessibleName('Showing who wakes');
	const size = (await icon.boundingBox())!;
	expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(43.5);
	const tonight = await rows.count();
	const count = list.getByTestId('step-count');
	await list.getByRole('checkbox', { name: 'Poisoner done' }).tap();
	await expect(count).toHaveText(`1 of ${tonight}`);

	await icon.tap();
	await expect(icon).toHaveAccessibleName('Showing the whole script');
	const spy = checklistRow(page, 'Spy');
	await expect(spy).toContainText('Not in play');
	await expect(spy.getByRole('checkbox')).toHaveCount(0);
	// The night's own steps, ticks and count are as they were, and the icon hasn't moved.
	await expect(list.getByRole('checkbox', { name: 'Poisoner done' })).toBeChecked();
	await expect(list.getByRole('checkbox')).toHaveCount(tonight);
	await expect(count).toHaveText(`1 of ${tonight}`);
	expect(await icon.boundingBox()).toEqual(size);
	// The Chef comes before the Empath on the sheet.
	const names = await rows.evaluateAll((all) => all.map((el) => el.getAttribute('data-step-row')));
	expect(names.indexOf('Chef')).toBeGreaterThan(names.indexOf('Poisoner'));
	expect(names.indexOf('Chef')).toBeLessThan(names.indexOf('Empath'));

	await icon.tap();
	await expect(icon).toHaveAccessibleName('Showing the whole script with night text');
	await expect(checklistRow(page, 'Poisoner')).toContainText('chooses a player');
	// The list shown is kept on the device; a phone's sheet closes on a reload.
	await page.reload();
	await openPane(page, 'Night');
	await expect(icon).toHaveAccessibleName('Showing the whole script with night text');

	await icon.tap();
	await expect(icon).toHaveAccessibleName('Showing who wakes');
	await expect(rows).toHaveCount(tonight);
	await expect(spy).toHaveCount(0);
});

test('a scrolled list stays where it was as the lists change', async ({ page }) => {
	await firstNight(page);
	await button(page).tap();
	await button(page).tap();
	const row = checklistRow(page, 'Empath');
	const box = nightChecklist(page).locator('ol');
	await row.evaluate((el) => el.scrollIntoView({ block: 'start' }));
	expect(await box.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	const top = async () => (await row.boundingBox())!.y - (await box.boundingBox())!.y;
	// To tonight's few rows, which may be too short to scroll, the row is in sight.
	await button(page).tap();
	await expect(row).toBeInViewport();
	// Between the names and the text the first row in sight doesn't move.
	await button(page).tap();
	await box.evaluate((el) => (el.scrollTop = 60));
	const first = await box.evaluate((el) => {
		const edge = el.getBoundingClientRect().top;
		const at = [...el.children].find((c) => c.getBoundingClientRect().bottom > edge)!;
		return { name: at.getAttribute('data-step-row')!, y: at.getBoundingClientRect().top };
	});
	await button(page).tap();
	const after = (await checklistRow(page, first.name).boundingBox())!.y;
	expect(Math.abs(after - first.y)).toBeLessThanOrEqual(1);
	expect(await top()).toBeGreaterThan(0);
});

test('between nights the icon lists the whole script too', async ({ page }) => {
	await firstNight(page);
	await nightChecklist(page).getByRole('button', { name: 'End night' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await openPane(page, 'Night');
	await expect(button(page)).toHaveAccessibleName('Showing who wakes');
	const spy = page.locator('[data-place="other:spy"]');
	const monk = page.locator('[data-place="other:monk"]');
	await expect(monk).toContainText('chooses a player');
	await expect(spy).toHaveCount(0);
	await button(page).tap();
	await expect(spy).toContainText('Not in play');
	await expect(monk).not.toContainText('chooses a player');
	await expect(monk).not.toContainText('Not in play');
	await button(page).tap();
	await expect(monk).toContainText('chooses a player');
});
