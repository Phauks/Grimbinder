import { expect, test, type Page } from '@playwright/test';
import { signIn } from './admin.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { paneButton } from './players.ts';
import { nameSeat } from './seat-name.ts';
import { signInWithCode } from './sign-in.ts';

// Saved games and History follow the signed-in account (Trevor, 2026-12-18: "account sync should
// sync everything"). What happens when two devices change one game is in
// src/lib/features/game/sync/sync-games.test.ts.

const part = () => Math.floor(Math.random() * 254) + 1;
const ip = () => `10.${part()}.${part()}.${part()}`;

/** Fetches what other devices sent, as coming back online does; a device also looks by itself. */
const lookNow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

const seatOne = (page: Page, name: string) =>
	page.getByRole('button', { name: new RegExp(`^Seat 1: ${name}`) });

test('a saved game carries on, ends and is deleted on another signed-in device', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	const email = `games-${Date.now()}-${part()}@example.com`;

	// A game started before signing in joins the account when the first sign-in sheet says so.
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await nameSeat(page, 1, 'Ana');
	const board = new URL(page.url()).pathname;
	await page.goto('/account');
	await signInWithCode(page, email);
	const sheet = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await expect(
		sheet.getByRole('checkbox', { name: '1 saved game', includeHidden: true })
	).toBeChecked();
	await sheet.getByRole('button', { name: 'Confirm' }).tap();
	await expect(sheet).toBeHidden();

	// The other device lists it and opens it as it was.
	const context = await browser.newContext({ ...testInfo.project.use });
	const other = await context.newPage();
	await other.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	await signIn(other, email);
	await other.goto('/join-game');
	const saved = other.getByRole('region', { name: 'Saved games' }).getByRole('link');
	await expect(async () => {
		await lookNow(other);
		await expect(saved).toHaveCount(1, { timeout: 2000 });
	}).toPass({ timeout: 30_000 });
	await saved.tap();
	await expect(other).toHaveURL(new RegExp(`${board}/?$`));
	await expect(seatOne(other, 'Ana')).toBeVisible();

	// Played on here, the open board there shows it.
	await page.goto(board);
	await nameSeat(page, 1, 'Bea');
	await expect(async () => {
		await lookNow(other);
		await expect(seatOne(other, 'Bea')).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: 40_000 });

	// Ended there, it is in History here with its winner.
	await paneButton(other, 'Session', 'End game');
	const end = other.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await other.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(end).toBeHidden();
	await page.goto('/history');
	const past = page.getByRole('region', { name: 'Games', exact: true }).getByRole('listitem');
	await expect(async () => {
		await lookNow(page);
		await expect(past).toHaveCount(1, { timeout: 2000 });
	}).toPass({ timeout: 40_000 });
	await expect(past).toContainText('Good won');

	// Deleted here, it is gone there too.
	await past.getByRole('button', { name: /^Delete / }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(past).toHaveCount(0);
	await other.goto('/history');
	const pastThere = other.getByRole('region', { name: 'Games', exact: true });
	await expect(async () => {
		await lookNow(other);
		await expect(pastThere.getByRole('listitem')).toHaveCount(0, { timeout: 2000 });
	}).toPass({ timeout: 40_000 });
	await context.close();
});

/** The board of a new game on a device signed in to a new account that has saved it. */
async function savedGame(page: Page): Promise<string> {
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	await signIn(page, `games-${Date.now()}-${part()}@example.com`);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	return new URL(page.url()).pathname;
}

const sentGame = (body: string | null) => /"changes":\[[^\]]*"kind":"game"/.test(body ?? '');

/** The account has the change to seat 1, and the device still has one game, with that name. */
async function expectOneGame(page: Page, board: string, name: string) {
	await page.waitForResponse(
		async (r) =>
			r.url().endsWith('/api/account/sync') &&
			sentGame(r.request().postData()) &&
			(await r.text()).includes('"status":"saved"')
	);
	await expect(page.getByText('A game was changed on two devices')).toHaveCount(0);
	await page.goto('/join-game');
	const saved = page.getByRole('region', { name: 'Saved games' }).getByRole('link');
	await expect(saved).toHaveCount(1);
	await page.goto(board);
	await expect(seatOne(page, name)).toBeVisible();
}

// Leaving a page just as a game was saved to the account, the next change was taken for another
// device's: the game was kept twice, and the open one went back to how it was before.
test('a game saved as the connection dropped is not taken for another device’s', async ({
	page
}) => {
	test.setTimeout(60_000);
	let lost = 0;
	await page.route('**/api/account/sync', async (route) => {
		if (lost || !sentGame(route.request().postData())) return route.fallback();
		lost++;
		// The account saves it; its answer never reaches the device.
		await route.fetch();
		await route.abort('connectionreset');
	});
	const board = await savedGame(page);
	await expect.poll(() => lost, { timeout: 30_000 }).toBe(1);
	const one = expectOneGame(page, board, 'Ana');
	await nameSeat(page, 1, 'Ana');
	await one;
});
