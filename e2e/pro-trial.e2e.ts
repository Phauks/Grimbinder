import { expect, test } from '@playwright/test';
import { NOTICES_API } from '../src/lib/core/payments/payments-api.ts';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult } from './friends.ts';

// The free trial of Pro (Trevor, 2026-12-24: 7 days, with a card), from the practice provider. Who
// can have one, its emails and its first payment are worker/payments/trials.test.ts. Admins only
// until Plans opens.

test('someone tries Pro free with a card, and cancels before it is charged', async ({
	page,
	request
}, testInfo) => {
	// Several pages one after another, and a second try can't pass: the account has had its trial.
	test.slow();
	await signIn(page, listedAdmin(testInfo, 23));
	await page.goto('/plans');
	await page.getByRole('button', { name: 'Try Pro free for 7 days' }).tap();
	const sheet = page.getByTestId('trial');
	await expect(sheet).toContainText(/From .+ \d+, each month, before tax\s*\$5\.00/);
	await expect(sheet.getByTestId('receipt-total')).toHaveText(/To pay today\s*\$0\.00/);
	await expect(sheet).toContainText('We’ll remind you 2 days before.');

	// The practice page to add a card on is the way back; the company says so a moment later.
	const back = page.waitForURL(/#paid\//);
	await sheet.getByRole('button', { name: 'Agree and add a card' }).tap();
	await sayAdult(page);
	await back;
	const id = page.url().split('#paid/')[1];
	const notice = await request.post(`${NOTICES_API}practice-test`, {
		headers: { 'Practice-Signature': 'practice' },
		data: { id, card: id }
	});
	expect(notice.status()).toBe(204);
	const plan = page.getByTestId('account-plan');
	await expect(plan).toHaveText(/^Free until .+, then \$5\.00 a month before tax$/);

	// The link in the emails asks at once; Cancel leaves it as it was.
	await page.goto('/plans');
	await expect(page.getByRole('button', { name: 'You have Pro' })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Try Pro free for 7 days' })).toBeDisabled();
	await page.goto('/account#cancel-plan');
	const asked = page.getByRole('alertdialog', { name: 'Cancel your trial?' });
	await expect(asked).toContainText('Your card won’t be charged');
	await asked.getByRole('button', { name: 'Cancel' }).tap();
	await expect(asked).toBeHidden();
	await page.getByRole('button', { name: 'Cancel trial' }).tap();
	await asked.getByRole('button', { name: 'Confirm' }).tap();
	await expect(plan).toHaveText(/^Ends .+/);
	await expect(page.getByRole('button', { name: 'Cancel trial' })).toBeDisabled();
});
