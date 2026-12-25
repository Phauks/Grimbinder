import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type TestInfo
} from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { signInQuietly } from './sign-in.ts';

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
	await guest.goto(`/join#${code}`);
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
	await expect(guest).toHaveURL(/\/join(#\d+)?$/);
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
	await expect(guest.getByRole('alert')).toHaveText(
		'To join a game, accept the Terms and Privacy policy.'
	);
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
