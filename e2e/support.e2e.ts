import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { menuAt, goTo } from './shell.ts';

// The Support page (plan M196; Trevor, 2026-12-24). Admins only until it takes payments
// (core/payments/support.ts `SUPPORT_OPEN`).

test('an admin picks an amount on the Support page, and nobody else sees it yet', async ({
	page
}, testInfo) => {
	await page.goto('/sponsor');
	await expect(page.getByText("You can't support the app here yet.")).toBeVisible();
	await expect((await menuAt(page, 'App')).getByRole('link', { name: 'Support us' })).toHaveCount(
		0
	);

	await signIn(page, listedAdmin(testInfo, 21));
	await goTo(page, 'Admin', 'Support us');
	await expect(page).toHaveURL(/\/sponsor$/);
	const other = page.getByRole('textbox', { name: 'Another amount, one time only' });
	// Monthly support is one of the offered amounts.
	await expect(other).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Support with $25 a month' })).toBeDisabled();
	await page.getByRole('radiogroup', { name: 'Amount' }).getByText('$50').click();
	await expect(page.getByRole('button', { name: 'Support with $50 a month' })).toBeVisible();

	await page.getByRole('radiogroup', { name: 'How often' }).getByText('One time').click();
	await other.fill('80');
	await expect(page.getByRole('button', { name: 'Support with $80 once' })).toBeVisible();
	await expect(page.getByText('gets you 12 months of Pro')).toBeVisible();
});

test('Plans points an admin on to the Support page', async ({ page }, testInfo) => {
	await page.goto('/plans');
	await signIn(page, listedAdmin(testInfo, 22));
	await goTo(page, 'Admin', 'Plans');
	await page.getByRole('link', { name: 'Want to give more?' }).click();
	await expect(page).toHaveURL(/\/sponsor$/);
});
