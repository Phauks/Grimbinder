import { expect, test } from '@playwright/test';
import { NOTICES_API } from '../src/lib/core/payments/payments-api.ts';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult } from './friends.ts';
import { menuAt, goTo } from './shell.ts';

// The Support page (plan M196; Trevor, 2026-12-24). Admins only until everything it
// promises works (core/payments/support.ts `SUPPORT_OPEN`).

test('an admin supports the app once and has it back, and nobody else sees it yet', async ({
	page,
	request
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
	await expect(page.getByRole('button', { name: 'Support with $25 a month' })).toBeEnabled();
	await page.getByRole('radiogroup', { name: 'Amount' }).getByText('$50').click();
	await expect(page.getByRole('button', { name: 'Support with $50 a month' })).toBeVisible();

	await page.getByRole('radiogroup', { name: 'How often' }).getByText('One time').click();
	await other.fill('80');
	await expect(page.getByRole('button', { name: 'Support with $80 once' })).toBeDisabled();
	await other.fill('60');
	const pay = page.getByRole('button', { name: 'Support with $60 once' });
	await expect(page.getByText('gets you 12 months of Pro')).toBeVisible();

	const back = page.waitForURL(/#thanks\//);
	await pay.click();
	await sayAdult(page);
	await back;
	const gift = page.url().split('#thanks/')[1];
	await expect(page.getByText('Thank you! Your Pro starts')).toBeVisible();
	const notice = await request.post(`${NOTICES_API}practice-test`, {
		headers: { 'Practice-Signature': 'practice' },
		data: { gift }
	});
	expect(notice.status()).toBe(204);
	await page.goto('/account');
	const thanks = page.getByRole('dialog', { name: 'Thank you for supporting us' });
	await expect(thanks).toContainText('1 year');
	await thanks.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByTestId('account-plan')).toContainText('for supporting the app');

	// Their name goes on the Credits page only once they type it.
	await page.goto('/profile');
	await expect(page.getByTestId('credits-name')).toHaveText('None');
	await page.getByRole('button', { name: 'Edit your Credits page name' }).click();
	const naming = page.getByRole('dialog', { name: 'Name on the Credits page' });
	await expect(naming.getByLabel('Name', { exact: true })).toHaveValue('');
	const shown = `Table ${testInfo.project.name}`;
	await naming.getByLabel('Name', { exact: true }).fill(shown);
	await naming.getByRole('button', { name: 'Show this name' }).click();
	await expect(page.getByTestId('credits-name')).toHaveText(shown);
	await page.goto('/credits');
	await expect(page.getByRole('main').getByRole('listitem').getByText(shown)).toBeVisible();

	// It can be had back, like any payment, and the name goes with it.
	await page.goto('/account');
	await page.getByRole('button', { name: 'Gifts' }).click();
	const list = page.getByTestId('gifts-given');
	await expect(list).toContainText('$60.00');
	await list.getByRole('button', { name: 'Refund your support' }).first().click();
	await page
		.getByRole('alertdialog', { name: 'Refund your support?' })
		.getByRole('button', { name: 'Confirm' })
		.click();
	await expect(list).toContainText('Refunded');
	await page.goto('/credits');
	await page
		.getByRole('dialog', { name: 'The Pro you got for supporting us has ended' })
		.getByRole('button', { name: 'Done' })
		.click();
	await expect(page.getByRole('button', { name: /^Supporters/ })).toBeVisible();
	await expect(page.getByText(shown)).toHaveCount(0);
});

test('Plans points an admin on to the Support page', async ({ page }, testInfo) => {
	await page.goto('/plans');
	await signIn(page, listedAdmin(testInfo, 22));
	await goTo(page, 'Admin', 'Plans');
	await page.getByRole('link', { name: 'Want to give more?' }).click();
	await expect(page).toHaveURL(/\/sponsor$/);
});
