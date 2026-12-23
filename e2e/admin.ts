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
export function listedAdmin(testInfo: TestInfo, n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9): string {
	return `${testInfo.project.name}-admin-${n}@example.com`;
}
