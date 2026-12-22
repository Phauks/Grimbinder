import { expect, type Page } from '@playwright/test';

/**
 * Deal to everyone, from the draw: the board opens with the deal to check, which nobody sees
 * until Show characters (Trevor, 2026-12-22). `show` shows them; otherwise the check is left with
 * Done, with nobody shown anything. Players with no phone then see theirs on the draw.
 */
export async function dealToEveryone(page: Page, { show = false } = {}): Promise<void> {
	await page.getByRole('button', { name: 'Deal to everyone' }).tap();
	const check = page.getByTestId('deal-check');
	await expect(check).toBeVisible();
	if (show) await page.getByRole('button', { name: 'Show characters', exact: true }).tap();
	else await check.getByRole('button', { name: 'Done' }).tap();
	await expect(check).toBeHidden();
}
