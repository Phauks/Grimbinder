/**
 * A page's ⋯ menu at the end of its title row, where every action past its three icon buttons
 * goes (Trevor, 2026-12-18: "A, icons on the title row").
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** The page's own ⋯ (a builder's included). */
export function pageMore(page: Page): Locator {
	return page.getByTestId('page-actions').getByRole('button', { name: 'More actions' });
}

/** Opens the page's ⋯ and returns its item named `name`, ready to tap. */
export async function pageAction(page: Page, name: string | RegExp): Promise<Locator> {
	const item = page.getByRole('menuitem', { name, exact: typeof name === 'string' });
	await expect(async () => {
		if (!(await item.isVisible())) await pageMore(page).click();
		await expect(item).toBeVisible({ timeout: 2000 });
	}).toPass();
	return item;
}

/** Opens the page's ⋯, checks whether its item can be used, and closes it again. */
export async function expectPageAction(
	page: Page,
	name: string | RegExp,
	usable: boolean
): Promise<void> {
	const item = await pageAction(page, name);
	if (usable) await expect(item).toBeEnabled();
	else await expect(item).toBeDisabled();
	await page.keyboard.press('Escape');
	await expect(item).toBeHidden();
}
