import { expect, test, type APIRequestContext } from '@playwright/test';
import { GIFTS_API, NOTICES_API, type GiftsStatus } from '../src/lib/core/payments/payments-api.ts';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult, sendRequest, signedIn, unique, waiting } from './friends.ts';

// Buying Pro for a friend (Trevor, 2026-12-24: "allow users to give memberships to other users",
// for "their friends in the app"), from the practice provider. Who may buy, when a gift waits and
// when it can go back are worker/payments/gifts.test.ts. Admins only until Plans opens.

/** The payment company says a gift was paid for. */
async function paid(request: APIRequestContext, gift: string): Promise<void> {
	const notice = await request.post(`${NOTICES_API}practice-test`, {
		headers: { 'Practice-Signature': 'practice' },
		data: { gift }
	});
	expect(notice.status()).toBe(204);
}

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
	await page.getByRole('button', { name: 'Give Pro', exact: true }).tap();
	const pay = sheet.getByRole('button', { name: 'Continue to payment' });
	await expect(pay).toBeDisabled();
	await sheet.getByRole('combobox', { name: 'Friend' }).tap();
	await page.getByRole('option', { name: bob.username }).tap();
	const total = sheet.getByTestId('receipt-total');
	await expect(total).toHaveText(/Once, before tax\s*\$5\.00/);
	await sheet.getByText('1 year', { exact: true }).tap();
	await sheet.getByRole('textbox', { name: 'Message' }).fill('For Friday’s game!');
	await expect(total).toContainText('$50.00');

	// The practice page to pay on is the way back; the company says it was paid a moment later.
	const back = page.waitForURL(/#gave\//);
	await pay.tap();
	await sayAdult(page);
	await back;
	const gift = page.url().split('#gave/')[1];
	await expect(page.getByText('Thank you! Your gift goes out')).toBeVisible();
	await paid(request, gift);

	// The friend is told, and it shows on their account.
	await bob.page.goto('/account');
	const told = bob.page.getByRole('dialog', { name: `${gifter} gave you Pro` });
	await expect(told).toContainText('“For Friday’s game!”');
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
	await row.getByRole('button', { name: `Actions for the gift to ${bob.username}` }).tap();
	await page.getByRole('menuitem', { name: 'Refund' }).tap();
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

// Pro for someone who may have no account yet (M230). What each state of a gift answers, and the
// email itself, are worker/payments/open-gifts.test.ts.
test('someone buys Pro as a link, and whoever opens it starts it', async ({
	page,
	browser,
	request
}, testInfo) => {
	// Two accounts and a payment: 20 seconds here, over 30 on a busy runner.
	test.slow();
	const gifter = unique('gifter');
	// A second try needs another admin: the first has said they are an adult.
	await signIn(page, listedAdmin(testInfo, 39 + testInfo.retry), gifter);
	await page.goto('/plans');
	await page.getByRole('button', { name: 'Give Pro', exact: true }).tap();
	const sheet = page.getByTestId('gift');
	const pay = sheet.getByRole('button', { name: 'Continue to payment' });
	await sheet.getByText('By email').tap();
	await expect(pay).toBeDisabled();
	await sheet.getByRole('textbox', { name: 'Their email' }).fill('sam@example.com');
	await expect(pay).toBeEnabled();
	await sheet.getByText('As a link').tap();
	await sheet.getByRole('textbox', { name: 'Who it’s for' }).fill('Robin');
	await sheet.getByRole('textbox', { name: 'Message' }).fill('Happy birthday!');

	const back = page.waitForURL(/#gave-link\//);
	await pay.tap();
	await sayAdult(page);
	await back;
	await paid(request, page.url().split('/').at(-1)!);
	const ready = page.getByRole('dialog', { name: 'Your gift is ready' });
	await expect(ready.getByTestId('gift-card')).toContainText(`A gift from ${gifter}`);
	// A press before the sheet listens for keys does nothing.
	await expect(async () => {
		await page.keyboard.press('Escape');
		await expect(ready).toBeHidden({ timeout: 1000 });
	}).toPass();

	await page.getByRole('button', { name: 'Gifts' }).tap();
	const row = page.getByTestId('gifts-given').getByRole('listitem').filter({ hasText: 'Robin' });
	await expect(row).toContainText('Not used yet');
	const { given } = (await (await page.request.get(GIFTS_API)).json()) as GiftsStatus;
	const link = `/your-gift#${given[0].open!.secret}`;

	// Anyone with the link sees what it is; it starts only when they press the button.
	const sam = await signedIn(browser, 'sam');
	await sam.page.goto(link);
	const gift = sam.page.getByTestId('gift');
	await expect(gift).toContainText(`${gifter} gave you Pro`);
	await expect(gift).toContainText('“Happy birthday!”');
	await sam.page.getByRole('button', { name: 'Start my Pro' }).tap();
	await expect(sam.page.getByText(/^You have Pro until /)).toBeVisible();

	await page.goto('/account');
	await page.getByRole('button', { name: 'Gifts' }).tap();
	await expect(row).toContainText(`Used by ${sam.username}`);
	await page.goto(link);
	await expect(page.getByText('This gift has been used.')).toBeVisible();
	await sam.page.context().close();
});
