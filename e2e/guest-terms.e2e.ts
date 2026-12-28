import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type Route,
	type TestInfo
} from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { newUsername, signInQuietly } from './sign-in.ts';

/**
 * Someone without an account accepts the Terms before they join a room, once on each device
 * (Trevor picked A, 2026-12-25: "Asked once on each device").
 */
async function openRoom(page: Page): Promise<string> {
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.goto('/');
	await page.getByRole('main').getByRole('link', { name: 'Create room' }).tap();
	const code = page.getByTestId('room-code').first();
	await expect(code).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	return (await code.textContent())!.replace(/\s/g, '');
}

/** A device nobody has used the app on. */
async function newDevice(browser: Browser, testInfo: TestInfo): Promise<Page> {
	const context = await browser.newContext({
		...testInfo.project.use,
		storageState: { cookies: [], origins: [] }
	});
	return context.newPage();
}

const question = (page: Page) => page.getByRole('alertdialog', { name: 'Before you join' });
const inRoom = (page: Page, code: string) => expect(page).toHaveURL(new RegExp(`/room#${code}$`));

async function accept(ask: Locator): Promise<void> {
	const confirm = ask.getByRole('button', { name: 'Confirm', exact: true });
	await expect(confirm).toBeDisabled();
	await ask.getByText('I’m 13 or over and accept the Terms and Privacy policy').tap();
	await confirm.tap();
	await expect(ask).toBeHidden();
}

test('a guest accepts the Terms as they join by code, once on their device', async ({
	page,
	browser
}, testInfo) => {
	const code = await openRoom(page);
	const guest = await newDevice(browser, testInfo);
	await guest.goto(`/join-game#${code}`);
	const join = guest.getByTestId('join-as-player');
	await join.tap();
	const ask = question(guest);
	await expect(ask.getByRole('link', { name: 'Read the Terms' })).toHaveAttribute(
		'href',
		/\/terms$/
	);
	await expectAccessible(guest);

	// Cancel leaves the code and its game as they were.
	await ask.getByRole('button', { name: 'Cancel', exact: true }).tap();
	await expect(ask).toBeHidden();
	await expect(guest).toHaveURL(/\/join-game(#\d+)?$/);
	await join.tap();
	await accept(ask);
	await inRoom(guest, code);

	// The answer is kept, for this room and any other.
	await guest.goto(`/join/${code}`);
	await inRoom(guest, code);
	await expect(ask).toBeHidden();
	await guest.context().close();
});

test('a guest who came by a link and said no can still accept and join', async ({
	page,
	browser
}, testInfo) => {
	const code = await openRoom(page);
	const guest = await newDevice(browser, testInfo);
	await guest.goto(`/join/${code}`);
	const ask = question(guest);
	await ask.getByRole('button', { name: 'Cancel', exact: true }).tap();
	await expect(guest.getByRole('alert')).toHaveText('Accept the Terms and Privacy policy to join.');
	await expect(page.getByTestId('room-status')).toHaveText('1 person');
	await guest.evaluate(() => localStorage.setItem('grim-games-room-name', '"Bob"'));
	await guest.reload();
	await ask.getByRole('button', { name: 'Cancel', exact: true }).tap();
	await guest.getByRole('button', { name: 'Read and accept' }).tap();
	await accept(ask);
	await inRoom(guest, code);
	await expect(page.getByTestId('room-status')).toHaveText('2 people');
	await guest.context().close();
});

test('someone signed in is not asked @data-check', async ({ page, browser }, testInfo) => {
	const code = await openRoom(page);
	const member = await newDevice(browser, testInfo);
	await member.goto('/');
	await signInQuietly(member, `terms-${crypto.randomUUID()}@example.com`);
	await member.goto(`/join/${code}`);
	await inRoom(member, code);
	await expect(question(member)).toBeHidden();
	await member.context().close();
});

/** Signed in on this page, with policies the account hasn't accepted until it says so. */
async function policyChanged(page: Page): Promise<string[]> {
	const accepted: string[] = [];
	const due = '2000-01-01';
	const answered = async (route: Route) => {
		try {
			const response = await route.fetch();
			const body = await response.json();
			if (body.user && !accepted.length) body.user.policyDue = due;
			await route.fulfill({ response, json: body });
		} catch {
			// The page that asked was left before its answer came.
		}
	};
	await page.route('**/api/auth/session', answered);
	await page.route('**/api/account/privacy', async (route) => {
		accepted.push(route.request().postDataJSON().acceptPrivacy);
		await answered(route);
	});
	await page.goto('/');
	await signInQuietly(page, `policy-${crypto.randomUUID()}@example.com`, newUsername());
	return accepted;
}
const changed = (page: Page) => page.getByRole('alertdialog', { name: 'Terms and Privacy policy' });

test('someone signed in accepts changed policies once, when they next open the app', async ({
	page
}) => {
	const accepted = await policyChanged(page);
	// The pages it is about, and Account, never ask.
	await page.goto('/privacy');
	await expect(page.getByRole('heading', { name: 'Your rights' })).toBeVisible();
	await expect(changed(page)).toBeHidden();

	await page.goto('/');
	const ask = changed(page);
	await expect(ask).toContainText('We changed our Terms and Privacy policy.');
	await expectAccessible(page);
	// Only an answer closes it.
	await page.keyboard.press('Escape');
	await expect(ask.getByRole('button', { name: 'Close' })).toHaveCount(0);
	await expect(ask).toBeVisible();
	await ask.getByRole('link', { name: 'Download or delete your account' }).tap();
	await expect(page).toHaveURL(/\/account$/);
	await expect(ask).toBeHidden();

	await page.goto('/');
	await accept(ask);
	expect(accepted).toEqual(['2000-01-01']);
	await page.reload();
	await expect(page.getByRole('main').getByRole('link', { name: 'Create room' })).toBeVisible();
	await expect(ask).toBeHidden();
});

test('saying no to changed policies signs out, and a room never asks', async ({ page }) => {
	await policyChanged(page);
	await page.goto('/room');
	await expect(page.getByTestId('room-code').first()).toHaveText(/\d{3} \d{3}/);
	await expect(changed(page)).toBeHidden();

	await page.goto('/');
	await changed(page).getByRole('button', { name: 'Cancel', exact: true }).tap();
	await expect(changed(page)).toBeHidden();
	await expect(page.getByText('Signed out on this device')).toBeVisible();
	const session = await page.request.get('/api/auth/session');
	expect((await session.json()).user).toBeNull();
});
