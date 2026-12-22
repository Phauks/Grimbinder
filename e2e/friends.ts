import {
	expect,
	test,
	type Browser,
	type BrowserContextOptions,
	type Page
} from '@playwright/test';
import { nameStoryteller, toBoard, chooseScript } from './new-game.ts';
import { signInWithCode } from './sign-in.ts';

// Friends' e2e helpers (plan F1): two accounts, each in its own browser. Local runs use the
// preview email sender, so each sign-in code is shown on screen.

export function unique(name: string): string {
	return `${name}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

/** A new account with a username, signed in on its own page. */
export async function signedIn(
	browser: Browser,
	name: string,
	/** Extra context options, such as a service worker for a push test (the config blocks it). */
	options: BrowserContextOptions = {}
): Promise<{ page: Page; username: string }> {
	const context = await browser.newContext({ ...test.info().project.use, ...options });
	const page = await context.newPage();
	// Sign-in attempts are limited per network address; each account gets its own.
	const part = () => Math.floor(Math.random() * 254) + 1;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });
	const email = `${unique(name)}@example.com`;
	await page.goto('/account');
	await signInWithCode(page, email);
	await expect(page.getByTestId('account-email')).toHaveText(email);

	const username = unique(name);
	await page.getByRole('button', { name: 'Change username' }).tap();
	const naming = page.getByRole('dialog', { name: 'Change username' });
	await naming.getByLabel('Username').fill(username);
	await naming.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('account-username')).toHaveText(username);
	return { page, username };
}

/** Answers the question an account's first public game asks (Trevor, 2026-12-22). */
export async function sayAdult(page: Page) {
	const asked = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await expect(asked.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await asked.getByText('I am 18 or over', { exact: true }).tap();
	await asked.getByRole('button', { name: 'Confirm' }).tap();
	await expect(asked).toBeHidden();
}

/** The same answer without the screen, for tests about something else. */
export async function adult(page: Page) {
	const answer = await page.request.put('/api/account/adult', {
		headers: { Origin: new URL(page.url()).origin },
		data: { adult: true }
	});
	expect(answer.ok()).toBe(true);
}

export async function sendRequest(page: Page, username: string) {
	await page.getByRole('button', { name: 'Add friend' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Add friend' });
	await dialog.getByLabel('Username', { exact: true }).fill(username);
	await dialog.getByRole('button', { name: 'Send request' }).tap();
	return dialog;
}

/** Starts a Trouble Brewing game and opens its room; returns the board's path and the code. */
export async function liveRoom(
	page: Page,
	storyteller?: string
): Promise<{ board: string; code: string }> {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await toBoard(page);
	if (storyteller) await nameStoryteller(page, storyteller);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	return { board, code };
}

/** Ann asks Bob by username and Bob accepts. */
export async function befriend(ann: { page: Page }, bob: { page: Page; username: string }) {
	await ann.page.goto('/friends');
	await expect(ann.page.getByTestId('friend-list-none')).toBeVisible();
	await expect(await sendRequest(ann.page, bob.username)).toBeHidden();
	await bob.page.goto('/friends');
	await bob.page.getByTestId('friend-incoming').getByRole('button', { name: 'Accept' }).tap();
	await expect(bob.page.getByTestId('friend-list')).toBeVisible();
}
