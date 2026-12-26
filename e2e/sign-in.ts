import { expect, type Locator, type Page } from '@playwright/test';
import { PRIVACY_VERSION } from '../src/lib/core/protocol/account/account-protocol.ts';

/** The code a preview build shows on screen in place of emailing it. */
export async function previewCode(page: Page): Promise<string> {
	const note = page.getByTestId('preview-code');
	await expect(note).toContainText('Preview build: no email is sent');
	const code = (await note.locator('strong').textContent()) ?? '';
	expect(code).toMatch(/^\d{6}$/);
	return code;
}

/** What a test's new account signs in with, beside a code. */
export const NEW_PASSWORD = 'correct horse battery';

/** A username no other test has, whose letters can't spell a word the app refuses ("fa9" did). */
export const newUsername = () =>
	`p${Array.from(crypto.getRandomValues(new Uint8Array(14)), (n) => 'hjlmpqrtvwxyz'[n % 13]).join('')}`;

/**
 * After signing in, until the device has joined the account or asks what to add to it. A test
 * leaves the page faster than a person can, and what it makes before then is asked about.
 */
export async function deviceJoined(page: Page): Promise<void> {
	const asks = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await expect(async () => {
		// A second account on the device has a place of its own, which the page reloads into.
		const joined = await page.evaluate(async () => {
			const { user } = await (await fetch('/api/auth/session')).json();
			const { first } = JSON.parse(localStorage.getItem('grim-games:slots:v1') ?? '{}');
			const place = first === user?.id ? '' : `@${user?.id}:`;
			return localStorage.getItem(`${place}grim-games:first-sign-in`);
		});
		expect(Boolean(joined) || (await asks.isVisible())).toBe(true);
	}).toPass({ timeout: 20_000 });
}

/**
 * Signs in with an emailed code on the sign-in form showing in `scope` (Trevor, 2026-12-18:
 * the email, Next, then a known address's options or Create your account). A new address
 * picks a username and a password and accepts the Privacy policy on the way. Waits until the device has joined
 * the account or asks about its data, not for what the page shows, which each caller checks.
 */
export async function signInWithCode(
	page: Page,
	email: string,
	scope: Page | Locator = page,
	/** What a new account is called; a known one keeps its own. */
	username = newUsername(),
	/** Off during a game, where the question about the device's data waits until it is left. */
	{ joins = true } = {}
): Promise<'created' | 'signed-in'> {
	await scope.getByLabel('Email address').fill(email);
	await scope.getByRole('button', { name: 'Next' }).tap();
	const create = scope.getByRole('button', { name: 'Create account' });
	const emailCode = scope.getByRole('button', { name: 'Email me a code' });
	await expect(create.or(emailCode).first()).toBeVisible();
	const creating = await create.isVisible();
	if (creating) {
		await scope.getByLabel('Username', { exact: true }).fill(username);
		await scope.getByLabel('Password', { exact: true }).fill(NEW_PASSWORD);
		await scope
			.getByText('I’m 13 or over and accept the Terms and Privacy policy', { exact: true })
			.tap();
		await create.tap();
	} else {
		await emailCode.tap();
	}
	// The last digit signs in, with no button to press.
	await scope.getByLabel(`Code sent to ${email}`).fill(await previewCode(page));
	if (joins) await deviceJoined(page);
	return creating ? 'created' : 'signed-in';
}

/**
 * Signs `page` in without the sign-in screen, making the account if there is none: one start,
 * where the screen takes two of the 20 a minute each address has (AUTH_STARTS). The app learns
 * of it when it next loads.
 */
export async function signInQuietly(page: Page, email: string, username?: string): Promise<void> {
	const headers = { Origin: new URL(page.url()).origin, 'Content-Type': 'application/json' };
	const start = await page.request.post('/api/auth/start', {
		headers,
		data: { email, ...(username && { username, password: NEW_PASSWORD }) }
	});
	expect(start.ok(), await start.text()).toBe(true);
	const { preview } = (await start.json()) as { preview: { code: string } };
	const data = {
		email,
		code: preview.code,
		password: NEW_PASSWORD,
		acceptPrivacy: PRIVACY_VERSION
	};
	expect((await page.request.post('/api/auth/verify', { headers, data })).ok()).toBe(true);
}

/**
 * An account made without the sign-in screen and left signed out. With no username it is an
 * account from before sign-up asked for one.
 */
export async function accountMade(page: Page, email: string, username?: string): Promise<void> {
	await signInQuietly(page, email, username);
	const headers = { Origin: new URL(page.url()).origin, 'Content-Type': 'application/json' };
	await page.request.post('/api/auth/sign-out', { headers });
}
