import type { Locator, Page } from '@playwright/test';

/** Opens one column's filter from a table's Filters button; returns its popover. */
export async function openFilter(table: Locator, column: string): Promise<Locator> {
	const page = table.page();
	await table.getByRole('button', { name: /^Filters/ }).tap();
	await page
		.getByRole('dialog', { name: 'Filters', exact: true })
		.getByRole('button', { name: new RegExp(`^${column} `) })
		.tap();
	return page.getByRole('dialog', { name: `Filter ${column}`, exact: true });
}

/** Sorts a table by a column: from its header, or from a narrow table's Sort by list. */
export async function sortBy(table: Locator, column: string): Promise<void> {
	const page = table.page();
	const header = table.getByRole('columnheader').getByRole('button', { name: column, exact: true });
	const list = table.getByRole('button', { name: /^Sort by/ });
	await header.or(list).first().waitFor();
	if (await header.count()) return header.tap();
	await list.tap();
	const sort = page.getByRole('dialog', { name: 'Sort by' });
	await sort.getByRole('button', { name: column, exact: true }).tap();
	await sort.getByRole('button', { name: 'Close' }).tap();
}

/**
 * What a page's tables have no room for at its width: a first column squeezed to a few
 * letters, or a row wider than its table (Trevor, 2026-12-23: the name leads every row).
 */
export function crampedTables(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		return [...document.querySelectorAll<HTMLElement>('.data-table')].flatMap((table) => {
			const row = table.querySelector<HTMLElement>('tbody tr:has(> .lead)');
			if (!row?.offsetWidth) return [];
			const name = table.querySelector('table')?.getAttribute('aria-label') ?? 'A table';
			const lead = row.querySelector<HTMLElement>('.lead')?.offsetWidth ?? 0;
			const over = [...row.children].some(
				(cell) => cell.getBoundingClientRect().right > row.getBoundingClientRect().right + 1
			);
			const head = table.querySelector('thead tr')!.getBoundingClientRect();
			const tools = table.querySelector('thead .tools')?.getBoundingClientRect();
			const wide = window.innerWidth;
			return [
				...(lead < 4 * rem ? [`${name} at ${wide}: first column ${Math.round(lead)} px`] : []),
				...(over ? [`${name} at ${wide}: cells run past the row`] : []),
				...(tools?.width && tools.right > head.right + 1
					? [`${name} at ${wide}: Filters is cut off`]
					: [])
			];
		});
	});
}
