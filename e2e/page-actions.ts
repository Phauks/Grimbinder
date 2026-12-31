/**
 * A page's own actions at the end of its bar (src/lib/ui/layout/PageBar.svelte): buttons with
 * their names where they fit, and the rest behind "More actions" (Trevor, 2026-12-28).
 */
import { expect, type Locator, type Page } from '@playwright/test';

const inBar = (page: Page) => page.getByTestId('page-actions');

/** The page's own menu (a builder's File menu included). */
export function pageMore(page: Page): Locator {
	return inBar(page).getByRole('button', { name: /^(More actions|File)$/ });
}

/** The action named `name`, ready to press: its button in the bar, or its item in the menu there. */
export async function pageAction(page: Page, name: string | RegExp): Promise<Locator> {
	const exact = typeof name === 'string';
	const action = inBar(page)
		.getByRole('button', { name, exact })
		.or(page.getByRole('menuitem', { name, exact }))
		.filter({ visible: true });
	await expect(async () => {
		if (!(await action.isVisible())) await pageMore(page).click({ timeout: 2000 });
		await expect(action).toBeVisible({ timeout: 2000 });
	}).toPass();
	return action;
}

/** Checks whether a page's action can be used, and closes the menu it may be in. */
export async function expectPageAction(
	page: Page,
	name: string | RegExp,
	usable: boolean
): Promise<void> {
	const action = await pageAction(page, name);
	if (usable) await expect(action).toBeEnabled();
	else await expect(action).toBeDisabled();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menu')).toHaveCount(0);
}

/** How many lines a page's title takes in its bar. */
export function titleLines(page: Page): Promise<number> {
	return page
		.getByTestId('page-bar')
		.locator('.title-text')
		.evaluate((el) => {
			const words = document.createRange();
			words.selectNodeContents(el);
			return new Set([...words.getClientRects()].map((line) => line.top)).size;
		});
}

/** Opens Search's "More filters", which holds Tags, Type and AI use, and returns what it shows. */
export async function moreFilters(page: Page): Promise<Locator> {
	const shown = page.getByRole('dialog', { name: 'More filters' });
	if (!(await shown.isVisible())) await page.getByRole('button', { name: /^More filters/ }).tap();
	await expect(shown).toBeVisible();
	return shown;
}

/** Closes "More filters" again. */
export async function closeMoreFilters(page: Page): Promise<void> {
	await expect(async () => {
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog', { name: 'More filters' })).toHaveCount(0, {
			timeout: 1000
		});
	}).toPass();
}

/** Lists `words` in the Workshop's Search: Enter puts the whole app's results away. */
export async function searchWorkshop(page: Page, words: string): Promise<void> {
	const box = page.getByTestId('app-search-field');
	await box.fill(words);
	await box.press('Enter');
}
