/**
 * The Library's menus (Trevor, 2026-12-23, option A: one tap opens an item, and a ⋯ holds the
 * rest): Add on its title row, "More for ..." on each row and on the open item.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export const libraryTable = (page: Page) => page.getByTestId('library-table');

/** The open item: a pane beside the list on a computer, over the screen on a phone or tablet. */
export const libraryItem = (page: Page, name: string | RegExp) =>
	page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));

/** Opens the menu behind `button` and returns its item, tried again when the menu closes early. */
async function menuItem(button: Locator, name: string): Promise<Locator> {
	const item = button.page().getByRole('menuitem', { name, exact: true });
	await expect(async () => {
		if (!(await item.isVisible())) await button.click({ timeout: 2000 });
		await expect(item).toBeVisible({ timeout: 2000 });
	}).toPass();
	return item;
}

/** One of a row's own actions, under its ⋯, ready to tap. */
export const rowAction = (page: Page, row: string, action: string) =>
	menuItem(
		libraryTable(page).getByRole('button', { name: `More for ${row}`, exact: true }),
		action
	);

/** One of the open item's actions past its buttons, under the ⋯ in its header. */
export const itemAction = (opened: Locator, action: string) =>
	menuItem(
		opened.getByTestId('library-item-actions').getByRole('button', { name: /^More for / }),
		action
	);

/** Something the Library's + adds. */
export const libraryAdd = (page: Page, name: string) =>
	menuItem(
		page.getByTestId('page-actions').getByRole('button', { name: 'Add', exact: true }),
		name
	);

/** The Library's Import box, open. */
export async function openImport(page: Page): Promise<void> {
	await (await libraryAdd(page, 'Import a file or link')).tap();
	await expect(page.getByRole('dialog', { name: 'Import', exact: true })).toBeVisible();
}

/** Brings a Tabletop Simulator table in by its file, as far as its own page. */
export async function importTableFile(page: Page, json: object): Promise<void> {
	await openImport(page);
	const box = page.getByRole('dialog', { name: 'Import', exact: true });
	await box.getByTestId('import-text').fill(JSON.stringify(json));
	await box.getByRole('button', { name: 'Confirm' }).tap();
	await page.waitForURL('**/import-table');
}

/** New folder makes "New folder" at once; Rename, under its ⋯, then names it. */
export async function newFolder(page: Page, name: string): Promise<void> {
	await (await libraryAdd(page, 'New folder')).tap();
	await (await rowAction(page, 'New folder', 'Rename')).tap();
	const dialog = page.getByRole('dialog', { name: 'Rename' });
	await dialog.getByRole('textbox', { name: 'Name' }).fill(name);
	await dialog.getByRole('textbox', { name: 'Name' }).press('Enter');
	await expect(dialog).toHaveCount(0);
}
