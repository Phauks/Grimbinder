import { expect, test } from '@playwright/test';
import { NOTICES_API } from '../src/lib/core/payments/payments-api.ts';
import { ADMIN_ACT_API } from '../src/lib/core/protocol/admin/act-protocol.ts';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult, sendRequest, signedIn, unique, waiting } from './friends.ts';

// One Pro plan for 4 people (Trevor, 2026-12-24: "multiple ppl can be at the same time and share",
// then "$14 for 4 people, $140 a year"), from the practice provider. Who can be on it, and when it
// ends for them, is worker/payments/shared.test.ts. Admins only until Plans opens.

test('someone buys a plan for 4 people, puts a friend on it, and the friend leaves', async ({
	page,
	browser,
	request
}, testInfo) => {
	// Two accounts and a payment: over 30 s on a busy machine, and a second try finds it already paid.
	test.slow();
	const payer = unique('payer');
	const bob = await signedIn(browser, 'bob');
	await signIn(page, listedAdmin(testInfo, 24), payer);
	await page.goto('/friends');
	await sendRequest(page, bob.username);
	await bob.page.goto('/friends');
	await waiting(bob.page).getByRole('button', { name: 'Accept' }).tap();
	await expect(bob.page.getByTestId('friend-list')).toBeVisible();

	await page.goto('/plans');
	await expect(page.getByRole('columnheader', { name: 'Pro' })).toContainText(
		'or $14 for 4 people'
	);
	await page.getByRole('button', { name: 'Get Pro' }).tap();
	const sheet = page.getByTestId('buy');
	const total = sheet.getByTestId('receipt-total');
	const pay = sheet.getByRole('button', { name: 'Continue to payment' });
	await expect(total).toContainText('$5.00');
	const height = async () => Math.round((await pay.boundingBox())!.y);
	const before = await height();
	await sheet.getByText('4 people', { exact: true }).tap();
	await expect(sheet).toContainText('You and up to 3 friends, $3.50 a month each.');
	await expect(total).toContainText('$14.00');
	expect(await height()).toBe(before);
	await sheet.getByText('Yearly', { exact: false }).first().tap();
	await expect(total).toContainText('$140.00');
	await expect(sheet).toContainText('$35.00 a year each');

	const back = page.waitForURL(/#paid\//);
	await pay.tap();
	await sayAdult(page);
	await back;
	const id = page.url().split('#paid/')[1];
	const notice = await request.post(`${NOTICES_API}practice-test`, {
		headers: { 'Practice-Signature': 'practice' },
		data: { id }
	});
	expect(notice.status()).toBe(204);

	// Whoever pays chooses the friends.
	await page.goto('/account');
	await expect(page.getByTestId('account-shared')).toHaveText('You. 3 places left');
	await page.getByRole('button', { name: 'People on your plan' }).tap();
	const people = page.getByTestId('share-plan');
	const on = people.getByRole('checkbox', { name: `${bob.username} is on your plan` });
	await people.locator('label').filter({ hasText: bob.username }).tap();
	await expect(people).toContainText('2 places left.');
	await expect(on).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('account-shared')).toHaveText(
		`You and ${bob.username}. 2 places left`
	);

	// The friend is told, has Pro, and can leave.
	await bob.page.goto('/account');
	const told = bob.page.getByRole('dialog', { name: `${payer} added you to their Pro plan` });
	await expect(told).toContainText(`${payer} pays for it`);
	await told.getByRole('button', { name: 'Done' }).tap();
	await expect(told).toBeHidden();
	const type = bob.page.getByTestId('account-plan-name');
	await expect(type).toHaveText(`Pro. On ${payer}’s plan`);
	const leave = bob.page.getByRole('button', { name: 'Leave plan' });
	await expect(leave).toBeVisible();

	// Pro an admin gives them comes first, and they can still leave.
	const { user } = (await (await bob.page.request.get('/api/auth/session')).json()) as {
		user: { id: string };
	};
	const given = await page.request.post(ADMIN_ACT_API, {
		headers: { Origin: new URL(page.url()).origin },
		data: { action: 'give-pro', account: user.id, reason: 'Testing', days: null }
	});
	expect(given.ok()).toBe(true);
	await bob.page.reload();
	await bob.page.getByRole('dialog').getByRole('button', { name: 'Done' }).tap();
	await expect(type).not.toContainText('plan');
	const place = bob.page.getByTestId('account-shared');
	await expect(place).toHaveText(`On ${payer}’s plan`);
	await leave.tap();
	await bob.page
		.getByRole('alertdialog', { name: 'Leave this plan?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	// The card is there only for the plan until Plans opens.
	await expect(place).toBeHidden();
	await expect(type).toContainText('Pro');
	await page.reload();
	await expect(page.getByTestId('account-shared')).toHaveText('You. 3 places left');
	await bob.page.context().close();
});
