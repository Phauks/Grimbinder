import { expect, test, type Page } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { sayAdult } from './forum-people.ts';
import { expectNothingCovered } from './occlusion.ts';
import { goTo } from './shell.ts';

// The Contribute page (M220; Trevor, 2026-12-28, "B: list with role details"): a role beside the
// list or in a sheet, and applying, which only the applicant and the admins read.

const roles = (page: Page) => page.getByTestId('contribute-roles');

/** The chosen role's details: beside the list where it fits, else in a sheet. */
async function openRole(page: Page, name: string) {
	await roles(page)
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.tap();
	const detail = page.getByTestId('role-detail');
	await expect(detail).toContainText('What you need');
	return detail;
}

test('someone applies to moderate, and an admin reads it', async ({ page, browser }, testInfo) => {
	test.slow();
	await page.goto('/');
	await goTo(page, 'App', 'Contribute');
	await expect(page).toHaveURL(/\/contribute$/);
	await expect(page.getByTestId('contribute-now')).toContainText('Answer rulings');
	const detail = await openRole(page, 'Moderator');
	await expect(detail).toContainText('2-Factor Authentication');
	await expectNothingCovered(page);

	// Signing in comes first, so nothing typed is lost to it.
	await signIn(page, `apply-${crypto.randomUUID().slice(0, 12)}@example.com`);
	await goTo(page, 'App', 'Contribute');
	await (await openRole(page, 'Moderator')).getByRole('button', { name: 'Apply' }).tap();
	const form = page.getByRole('dialog', { name: 'Apply to help' });
	const send = form.getByRole('button', { name: 'Send' });
	await expect(send).toBeDisabled();
	const about = `I run a weekly game ${Date.now()}`;
	await form.getByRole('textbox', { name: 'About you' }).fill(about);
	await send.tap();
	await sayAdult(page);
	await expect(form.getByTestId('apply-sent')).toContainText('Sent to the admins');
	await form.getByRole('button', { name: 'Open' }).tap();
	await expect(page).toHaveURL(/\/forum\/request\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moderator application');
	await expect(page.getByRole('main')).toContainText(about);
	await expect(page.getByRole('navigation', { name: 'Breadcrumbs' })).toContainText('Application');

	// The admin finds it at the same address.
	const admin = await (await browser.newContext()).newPage();
	await admin.goto('/account');
	await signIn(admin, listedAdmin(testInfo, 1));
	await admin.goto(new URL(page.url()).pathname);
	await expect(admin.getByRole('main')).toContainText(about);
});
