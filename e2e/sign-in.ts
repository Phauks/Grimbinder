import { expect, type Locator, type Page } from '@playwright/test';

/** The code a preview build shows on screen in place of emailing it. */
export async function previewCode(page: Page): Promise<string> {
	const note = page.getByTestId('preview-code');
	await expect(note).toContainText('Preview build: no email is sent');
	const code = (await note.locator('strong').textContent()) ?? '';
	expect(code).toMatch(/^\d{6}$/);
	return code;
}

/**
 * Signs in with an emailed code on the sign-in form showing in `scope` (Trevor, 2026-12-18:
 * the email, Next, then a known address's options or Create your account). A new address
 * accepts the Privacy policy on the way. Waits until the code is typed, not for what the
 * page shows once signed in, which each caller checks.
 */
export async function signInWithCode(
	page: Page,
	email: string,
	scope: Page | Locator = page
): Promise<'created' | 'signed-in'> {
	await scope.getByLabel('Email address').fill(email);
	await scope.getByRole('button', { name: 'Next' }).tap();
	const create = scope.getByRole('button', { name: 'Create account' });
	const emailCode = scope.getByRole('button', { name: 'Email me a code' });
	await expect(create.or(emailCode).first()).toBeVisible();
	const creating = await create.isVisible();
	if (creating) {
		await scope
			.getByText('I am 13 or over and accept the Terms and Privacy policy', { exact: true })
			.tap();
		await create.tap();
	} else {
		await emailCode.tap();
	}
	// The last digit signs in, with no button to press.
	await scope.getByLabel(`Code sent to ${email}`).fill(await previewCode(page));
	return creating ? 'created' : 'signed-in';
}
