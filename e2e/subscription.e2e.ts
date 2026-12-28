import { expect, test } from '@playwright/test';
import { NOTICES_API } from '../src/lib/core/payments/payments-api.ts';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult } from './friends.ts';

// Buying Pro and ending it, on screen, from the practice provider (worker/payments/), which only a
// local server runs. What the API decides is payments.e2e.ts. Admins only until Plans opens.

test('someone buys Pro covering the fees, then ends it for a refund', async ({
	page,
	request
}, testInfo) => {
	await signIn(page, listedAdmin(testInfo, 9));
	const plan = page.getByTestId('account-plan');
	const total = page.getByTestId('receipt-total');
	await expect(plan).toHaveText('No paid plan');
	const type = page.getByTestId('account-plan-name');
	await expect(type).toHaveText('Free Forever');
	await expect(page.getByTestId('account-role')).toHaveText('Admin');
	await page.getByRole('link', { name: 'See plans' }).tap();

	await page.getByRole('button', { name: 'Get Pro' }).tap();
	await expect(total).toHaveText(/Each month, before tax\s*\$5\.00/);
	const sum = page.getByTestId('cover-sum');
	await expect(sum).toHaveText(/About 7\.1% of \$5\.70\s*\$0\.40\s*Fixed fee\s*\$0\.30/);
	// Turning it on moves nothing.
	const pay = page.getByRole('button', { name: 'Continue to payment' });
	const before = await pay.boundingBox();
	await page.getByText('Cover the payment fees').tap();
	await expect(total).toContainText('$5.70');
	expect(await pay.boundingBox()).toEqual(before);
	await page.getByText('Yearly', { exact: true }).tap();
	await expect(total).toHaveText(/Each year, before tax\s*\$54\.14/);
	await page.getByText('Monthly', { exact: true }).tap();

	// The practice page to pay on is the way back; the company says it was paid a moment later.
	const back = page.waitForURL(/#paid\//);
	await pay.tap();
	// Paying is for people 18 or over, asked once (core/ages.ts).
	await sayAdult(page);
	await back;
	const id = page.url().split('#paid/')[1];
	await expect(plan).toHaveText('Waiting for your payment');
	const notice = (data: object) =>
		request.post(`${NOTICES_API}practice-test`, {
			headers: { 'Practice-Signature': 'practice' },
			data
		});
	expect((await notice({ id })).status()).toBe(204);
	await expect(plan).toHaveText(/^\$5\.70 before tax, on /);
	await expect(page.getByText('Monthly plan')).toBeVisible();
	await expect(type).toHaveText('Pro');

	// Covering stops from the next payment.
	await page.getByRole('checkbox', { name: 'Cover the payment fees' }).uncheck({ force: true });
	await expect(plan).toHaveText(/^\$5\.00 before tax, on /);

	// Stop renewing keeps the time paid for; ending it now gives the payment back.
	const cancel = page.getByRole('button', { name: 'Cancel plan' });
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await cancel.tap();
	await expect(total).toHaveText(/Refund to your card\s*\$5\.70/);
	await page.getByText('Stop renewing').tap();
	await expect(total).toContainText('$0.00');
	await confirm.tap();
	await expect(plan).toHaveText(/^Ends /);
	await cancel.tap();
	await expect(total).toContainText('$5.70');
	await confirm.tap();
	await expect(plan).toHaveText('No paid plan');
	await expect(type).toHaveText('Free Forever');
});
