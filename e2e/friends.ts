import {
	expect,
	test,
	type Browser,
	type BrowserContext,
	type BrowserContextOptions,
	type Page
} from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { setPlayerName } from './player-name.ts';
import { signInWithCode } from './sign-in.ts';

// Friends' e2e helpers (plan F1): two accounts, each in its own browser. Local runs use the
// preview email sender, so each sign-in code is shown on screen.

export function unique(name: string): string {
	return `${name}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

/*
 * The browsers `signedIn` opened for the test that is running. Playwright closes only the one it
 * opens itself, so these stayed open until the worker ended, about 290 MB each: the Workshop's
 * tests, run one after another, ran a 16 GB machine out of memory (2026-12-31).
 */
let openFor: ReturnType<typeof test.info> | undefined;
let open: BrowserContext[] = [];

/** Closes what the test before this one left open. */
async function closeLeftOpen() {
	if (openFor === test.info()) return;
	openFor = test.info();
	const left = open;
	open = [];
	await Promise.all(left.map((context) => context.close()));
}

/** A new account with a username, signed in on its own page. */
export async function signedIn(
	browser: Browser,
	name: string,
	/** Extra context options, such as a service worker for a push test (the config blocks it). */
	options: BrowserContextOptions = {}
): Promise<{ page: Page; username: string }> {
	await closeLeftOpen();
	const context = await browser.newContext({ ...test.info().project.use, ...options });
	open.push(context);
	const page = await context.newPage();
	// Sign-in attempts are limited per network address; each account gets its own.
	const part = () => Math.floor(Math.random() * 254) + 1;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });
	const email = `${unique(name)}@example.com`;
	await page.goto('/account');
	const username = unique(name);
	await signInWithCode(page, email, page, username);
	await expect(page.getByTestId('account-email')).toHaveText(email);
	await expect(page.getByTestId('account-username')).toHaveText(username);
	return { page, username };
}

/** Answers the question an account's first public game asks (Trevor, 2026-12-22). */
export async function sayAdult(page: Page) {
	const asked = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await expect(asked.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await asked.getByText('I’m 18 or over', { exact: true }).tap();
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

/** The rows waiting for an answer on Friends (invites, requests and scripts). */
export const waiting = (page: Page) => page.getByTestId('friend-waiting').getByRole('listitem');

/** Opens Friend settings from the gear on Friends, if it isn't open. */
export async function friendSettings(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Friend settings' });
	if (!(await dialog.isVisible())) {
		await page.getByRole('button', { name: 'Friend settings' }).tap();
		await expect(dialog).toBeVisible();
	}
	return dialog;
}

/** Closes Friend settings, so the page under it can be tapped. */
export async function closeFriendSettings(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Friend settings' });
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(dialog).toBeHidden();
}

/** Requests sent, in Friend settings, names `username`, or nobody. */
export async function expectSent(page: Page, username?: string) {
	const settings = await friendSettings(page);
	if (username) await expect(settings.getByTestId('friend-outgoing')).toContainText(username);
	else await expect(settings.getByTestId('friend-outgoing-none')).toBeVisible();
	await closeFriendSettings(page);
}

/** Takes back the one request sent. */
export async function cancelRequest(page: Page) {
	await (await friendSettings(page)).getByRole('button', { name: 'Cancel request' }).tap();
	await expectSent(page);
}

export async function sendRequest(page: Page, username: string) {
	// The header's button; a recent player's row has its own.
	await page.getByRole('button', { name: 'Add friend' }).first().tap();
	const dialog = page.getByRole('dialog', { name: 'Add friend' });
	await dialog.getByLabel('Username', { exact: true }).fill(username);
	await dialog.getByRole('button', { name: 'Send request' }).tap();
	return dialog;
}

/** Starts a First Round game and opens its room; returns the board's path and the code. */
export async function liveRoom(
	page: Page,
	storyteller?: string
): Promise<{ board: string; code: string }> {
	// Named first: the game is created with the name, so leaving the board can't outrun its save.
	if (storyteller) {
		await page.goto('/profile');
		await setPlayerName(page, storyteller);
	}
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await toBoard(page);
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
	await waiting(bob.page).getByRole('button', { name: 'Accept' }).tap();
	await expect(bob.page.getByTestId('friend-list')).toBeVisible();
}
