import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { signInWithCode } from './sign-in.ts';

/**
 * Our own app asks once, on its first opening, whether to sign in or go on as a guest, before
 * anything asks for a name (Trevor, 2026-12-26; he picked "Yes, in the app only").
 */
const inOurApp = (page: Page) =>
	page.addInitScript(() =>
		Object.assign(window, { saloonApp: { system: 'android', version: '1.0.0', can: [] } })
	);
const question = (page: Page) => page.getByTestId('first-open');
const guest = (page: Page) => question(page).getByRole('button', { name: 'Continue as a guest' });

test('the app asks first, and a guest is asked once', async ({ page }) => {
	await inOurApp(page);
	await page.goto('/');
	await expectAccessible(page);
	expect((await guest(page).boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
	await guest(page).tap();
	await expect(question(page)).toBeHidden();
	await expect(page.getByRole('main').getByRole('link', { name: 'Create room' })).toBeVisible();
	await page.reload();
	await expect(page.getByRole('main').getByRole('link', { name: 'Create room' })).toBeVisible();
	await expect(question(page)).toBeHidden();
});

test('signing in from it, and going back to it', async ({ page }) => {
	await inOurApp(page);
	await page.goto('/faq');
	const signIn = question(page).getByRole('button', { name: 'Sign in or sign up' });
	await signIn.tap();
	await expect(page.getByTestId('sign-in')).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).tap();
	await signIn.tap();
	await signInWithCode(page, `first-${crypto.randomUUID().slice(0, 12)}@example.com`);
	await expect(page).toHaveURL(/\/faq$/);
	await expect(question(page)).toBeHidden();
});

test('a room’s link waits under it, and nothing asks for a name before it', async ({ page }) => {
	await inOurApp(page);
	await page.goto('/join/000000');
	await expect(question(page)).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await guest(page).tap();
	await expect(page).toHaveURL(/\/join-game/);
});

test('a browser is never asked', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('main').getByRole('link', { name: 'Create room' })).toBeVisible();
	await expect(question(page)).toHaveCount(0);
});
