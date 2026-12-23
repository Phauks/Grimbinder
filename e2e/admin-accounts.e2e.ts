import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { theMenu } from './shell.ts';
import { totpCode, totpStep } from '../worker/account/totp.ts';
import { crampedTables, openFilter } from './tables.ts';

// Accounts (plan S27, Trevor 2026-10-30: "accounts should allow seeing all accounts as a base,
// and clicking into an account opens a modal for the details"): an admin sees every account in a
// table like Live games (Trevor, 2026-11-12), opens one, then clears its Profile, signs it out
// everywhere, removes its username or deletes it.

test('an admin sees every account, opens one and signs it out, removes its username and deletes it', async ({
	page,
	browser
}, testInfo) => {
	// Someone's account, with a username.
	const email = `${testInfo.project.name}-accounts-${Date.now().toString(36)}@example.com`;
	const name = `acc${Date.now().toString(36)}`;
	await signIn(page, email);
	await page.getByRole('button', { name: 'Change username' }).tap();
	const naming = page.getByRole('dialog', { name: 'Change username' });
	await naming.getByLabel('Username').fill(name);
	await naming.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('account-username')).toHaveText(name);

	// And a tag-line on their Profile, which their device sends to the account.
	await page.goto('/profile');
	await page.getByRole('button', { name: 'Edit tag-line' }).tap();
	const tagline = page.getByRole('dialog', { name: 'Tag-line', exact: true });
	await tagline.getByRole('textbox').fill('Something cruel');
	const kept = page.waitForResponse(
		(answer) => answer.url().endsWith('/api/account/sync') && answer.ok()
	);
	await tagline.getByRole('button', { name: 'Save' }).tap();
	await kept;

	const adminContext = await browser.newContext({ ...testInfo.project.use });
	const admin = await adminContext.newPage();
	// Signed out, the routes are not there at all, and the page says who it is for.
	expect((await admin.request.post('/api/admin/accounts/list', { data: {} })).status()).toBe(404);
	await admin.goto('/accounts');
	await expect(admin.getByText('Only admin accounts see accounts.')).toBeVisible();

	const adminEmail = listedAdmin(testInfo, 4);
	await signIn(admin, adminEmail);
	await (await theMenu(admin)).getByRole('link', { name: 'Accounts' }).tap();
	await expect(admin).toHaveURL(/\/accounts$/);
	// Every account is listed with no filter on, the most recently used first: the admin's own,
	// just signed in, is on the first page whatever else the server holds.
	const list = admin.getByTestId('admin-accounts');
	await expect(list.getByRole('button', { name: adminEmail })).toBeVisible();
	expect(await crampedTables(admin)).toEqual([]);

	// A column's filter narrows the list by any part of a username.
	const filterBy = async (column: string, text: string) => {
		const popover = await openFilter(list, column);
		await popover.getByLabel(`Search ${column}`, { exact: true }).fill(text);
		await popover.getByRole('button', { name: 'Close' }).tap();
	};
	await filterBy('Username', name.slice(1).toUpperCase());
	await expect(list.getByRole('rowheader')).toHaveCount(1);
	await list.getByRole('button', { name: email }).tap();
	const details = admin.getByRole('dialog', { name: email });
	await expect(details.getByTestId('admin-account-username')).toHaveText(name);
	await expect(details.getByTestId('admin-account-devices')).toHaveText('1');

	// Clear a reported profile: the words leave the account, and the person's own device.
	await expect(details.getByTestId('admin-account-profile')).toHaveText('Set');
	await details.getByRole('button', { name: 'Clear profile' }).tap();
	await admin
		.getByRole('alertdialog', { name: 'Clear this profile?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(details.getByTestId('admin-account-profile')).toHaveText('None');
	await page.reload();
	await expect(page.getByTestId('flavour-text')).toHaveText('None');

	// Sign out everywhere: the person's device is signed out.
	await details.getByRole('button', { name: 'Sign out everywhere' }).tap();
	await admin
		.getByRole('alertdialog', { name: 'Sign out every device?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(details.getByTestId('admin-account-devices')).toHaveText('0');
	const session = await page.evaluate(
		async () => (await (await fetch('/api/auth/session')).json()).user as unknown
	);
	expect(session).toBeNull();

	// Remove the username.
	await details.getByRole('button', { name: 'Remove username' }).tap();
	await admin
		.getByRole('alertdialog', { name: 'Remove this username?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(details.getByTestId('admin-account-username')).toHaveText('None');

	// Delete it: it leaves the list.
	await details.getByRole('button', { name: 'Delete account' }).tap();
	await admin
		.getByRole('alertdialog', { name: 'Delete this account?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(details).toBeHidden();
	await expect(list.getByRole('rowheader')).toHaveCount(0);
	await expect(list.getByRole('cell', { name: 'No accounts' })).toBeVisible();
	await admin.reload();
	await expect(
		admin.getByTestId('admin-accounts').getByRole('button', { name: adminEmail })
	).toBeVisible();
	await expect(admin.getByRole('button', { name: email })).toHaveCount(0);

	await adminContext.close();
});

test('an account that is not an admin gets no Accounts', async ({ page }, testInfo) => {
	await signIn(page, `${testInfo.project.name}-not-admin-${Date.now().toString(36)}@example.com`);
	expect(
		(
			await page.request.post('/api/admin/accounts/list', {
				data: {},
				headers: { Origin: new URL(page.url()).origin }
			})
		).status()
	).toBe(404);
	await expect((await theMenu(page)).getByRole('link', { name: 'Accounts' })).toHaveCount(0);
	await page.goto('/accounts');
	await expect(page.getByText('Only admin accounts see accounts.')).toBeVisible();
});

// Trevor, 2026-12-22: "a second step for admins". What each code does is tested in
// worker/account/second-step.test.ts; here, the screens, on an admin account of its own that is
// deleted at the end, so a retry takes another.
test('an admin sets up a second step, and a new sign-in enters it before the admin pages', async ({
	page
}, testInfo) => {
	const email = listedAdmin(testInfo, 10 + testInfo.retry);
	await signIn(page, email);
	const status = page.getByTestId('account-second-step');
	await expect(status).toHaveText('Not set up. Admin pages need it.');
	await page.getByRole('button', { name: 'Set up', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Second step' });
	await expect(
		dialog.getByRole('img', { name: 'QR code for your authenticator app' })
	).toBeVisible();
	const key = (await dialog.getByTestId('second-step-key').textContent())!;
	await dialog.getByLabel('Code from the app').fill(await totpCode(key, totpStep(Date.now())));
	const saved = page.getByRole('dialog', { name: 'Your backup codes' });
	const listed = saved.getByTestId('backup-codes').getByRole('listitem');
	await expect(listed).toHaveCount(10);
	const codes = await listed.allTextContents();
	await saved.getByRole('button', { name: 'I saved them' }).tap();
	await expect(status).toHaveText('On, with an authenticator app');

	// Signed in again: the menu still has the admin pages, which ask for the step.
	await page.getByRole('button', { name: 'Sign out', exact: true }).first().tap();
	await signIn(page, email);
	await expect(status).toHaveText('Not entered on this device yet');
	await (await theMenu(page)).getByRole('link', { name: 'Accounts' }).tap();
	await page.getByRole('button', { name: 'Enter code' }).tap();
	await dialog.getByLabel('Code from the app').fill('000000');
	await expect(dialog.getByTestId('second-step-error')).toContainText('That code is not right');
	await dialog.getByRole('button', { name: 'Use a backup code' }).tap();
	await dialog.getByLabel('Backup code', { exact: true }).fill(codes[0]);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId('admin-accounts')).toBeVisible();

	await page.goto('/account');
	await page.getByRole('button', { name: 'Delete account' }).tap();
	const deleting = page.getByRole('alertdialog', { name: 'Delete your account?' });
	const id = (await page.getByTestId('account-id').textContent()) ?? '';
	await deleting.getByLabel(`Type ${id} to confirm`).fill(id);
	await deleting.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('sign-in')).toBeVisible();
});
