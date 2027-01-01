import { expect, test } from '@playwright/test';
import { NOTICES_API } from '../src/lib/core/payments/payments-api.ts';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult, sendRequest, signedIn, unique, waiting } from './friends.ts';

// Buying Pro for a friend (Trevor, 2026-12-24: "allow users to give memberships to other users",
// for "their friends in the app"), from the practice provider. Who may buy, when a gift waits and
// when it can go back are worker/payments/gifts.test.ts. Admins only until Plans opens.

test('someone buys Pro for a friend, who is told, then has it refunded', async ({
	page,
	browser,
	request
}, testInfo) => {
	// Two sign-ins, a friendship, the payment and its refund: close to the 30 s default on a busy
	// runner, and a second try can't pass, as the admin has already said they're an adult.
	test.slow();
	const gifter = unique('gifter');
	const bob = await signedIn(browser, 'bob');
	await signIn(page, listedAdmin(testInfo, 19), gifter);
	await page.goto('/friends');
	await sendRequest(page, bob.username);
	await bob.page.goto('/friends');
	await waiting(bob.page).getByRole('button', { name: 'Accept' }).tap();
	await expect(bob.page.getByTestId('friend-list')).toBeVisible();

	// From the friend's own menu, they are chosen already.
	await page.goto('/friends');
	await page.getByRole('button', { name: `Actions for ${bob.username}` }).tap();
	await page.getByRole('menuitem', { name: 'Give Pro' }).tap();
	const sheet = page.getByTestId('gift');
	await expect(sheet.getByRole('combobox', { name: 'Friend' })).toContainText(bob.username);
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();

	// From Plans, nobody is until they choose.
	await page.goto('/plans');
	await page.getByRole('button', { name: 'Give Pro to a friend' }).tap();
	const pay = sheet.getByRole('button', { name: 'Continue to payment' });
	await expect(pay).toBeDisabled();
	await sheet.getByRole('combobox', { name: 'Friend' }).tap();
	await page.getByRole('option', { name: bob.username }).tap();
	const total = sheet.getByTestId('receipt-total');
	await expect(total).toHaveText(/Once, before tax\s*\$5\.00/);
	await sheet.getByText('1 year', { exact: true }).tap();
	await expect(total).toContainText('$50.00');

	// The practice page to pay on is the way back; the company says it was paid a moment later.
	const back = page.waitForURL(/#gave\//);
	await pay.tap();
	await sayAdult(page);
	await back;
	const gift = page.url().split('#gave/')[1];
	await expect(page.getByText('Thank you! We’ll tell your friend')).toBeVisible();
	const notice = await request.post(`${NOTICES_API}practice-test`, {
		headers: { 'Practice-Signature': 'practice' },
		data: { gift }
	});
	expect(notice.status()).toBe(204);

	// The friend is told, and it shows on their account.
	await bob.page.goto('/account');
	const told = bob.page.getByRole('dialog', { name: `${gifter} gave you Pro` });
	await expect(told).toContainText(/How long\s*1 year, until /);
	await told.getByRole('button', { name: 'Done' }).tap();
	await expect(told).toBeHidden();
	await expect(bob.page.getByTestId('account-plan-name')).toHaveText(
		new RegExp(`^Pro\\. Until .+, a gift from ${gifter}$`)
	);

	// The buyer can have all of it back for 14 days, which ends it.
	await expect(page.getByTestId('account-gifts')).toHaveText(/^You gave \d+$/);
	await page.getByRole('button', { name: 'Gifts' }).tap();
	const row = page
		.getByTestId('gifts-given')
		.getByRole('listitem')
		.filter({ hasText: bob.username });
	await expect(row).toContainText(/1 year, \$50\.00, /);
	await row.getByRole('button', { name: `Refund the gift to ${bob.username}` }).tap();
	const asked = page.getByRole('alertdialog', { name: 'Refund this gift?' });
	await expect(asked).toContainText('$50.00 goes back to your card');
	await asked.getByRole('button', { name: 'Confirm' }).tap();
	await expect(row).toContainText('Refunded');
	await expect(row.getByRole('button')).toHaveCount(0);

	await bob.page.reload();
	await expect(
		bob.page.getByRole('dialog', { name: `The Pro from ${gifter} has ended` })
	).toBeVisible();
	await bob.page.context().close();
});
