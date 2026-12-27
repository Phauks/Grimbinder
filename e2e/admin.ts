import { expect, type Page, type TestInfo } from '@playwright/test';
import { deviceJoined, newUsername, signInQuietly } from './sign-in.ts';

/** Signs in, and opens the Account page; a new account is called `username`. */
export async function signIn(page: Page, email: string, username = newUsername()) {
	await page.goto('/account');
	// A local server reused between runs already has the admin accounts.
	await signInQuietly(page, email, username);
	await page.reload();
	await deviceJoined(page);
	await expect(page.getByTestId('account-email')).toHaveText(email);
}

/**
 * An admin from the start, named in ADMIN_EMAILS like Trevor in Cloudflare (playwright.config.ts).
 * One per test and project, since tests run in parallel and a new code replaces the last.
 */
export function listedAdmin(testInfo: TestInfo, n: number): string {
	return `${testInfo.project.name}-admin-${n}@example.com`;
}

/** An owner, named in OWNER_EMAILS; one per test and project, as `listedAdmin`. */
export function listedOwner(testInfo: TestInfo, n: number): string {
	return `${testInfo.project.name}-owner-${n}@example.com`;
}

/** Fills in why on the sheet `title` that an admin action asks with, and does it. */
export async function sayWhy(
	page: Page,
	title: string,
	button: string,
	rule = 'Spam, or attacks on the app'
) {
	const sheet = page.getByRole('dialog', { name: title });
	await sheet.getByRole('combobox', { name: 'Rule broken' }).tap();
	await page.getByRole('option', { name: rule }).tap();
	const reason = sheet.getByRole('textbox', { name: "What happened (they'll see this)" });
	if (await reason.isEnabled()) await reason.fill('You sent adverts to strangers.');
	await sheet.getByRole('button', { name: button, exact: true }).tap();
	await expect(sheet).toBeHidden();
}
