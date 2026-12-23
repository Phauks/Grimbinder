import { expect, type Page, type TestInfo } from '@playwright/test';
import { newUsername, signInWithCode } from './sign-in.ts';

/** Signs in with a code, as the local server shows it on screen; a new account is called `username`. */
export async function signIn(page: Page, email: string, username = newUsername()) {
	await page.goto('/account');
	// A local server reused between runs already has the admin accounts.
	await signInWithCode(page, email, page, username);
	await expect(page.getByTestId('account-email')).toHaveText(email);
}

/**
 * An admin from the start, named in ADMIN_EMAILS like Trevor in Cloudflare (playwright.config.ts).
 * One per test and project, since tests run in parallel and a new code replaces the last.
 */
export function listedAdmin(testInfo: TestInfo, n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10): string {
	return `${testInfo.project.name}-admin-${n}@example.com`;
}
