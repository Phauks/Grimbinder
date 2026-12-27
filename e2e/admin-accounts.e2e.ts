import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import type { AdminStatus } from '../src/lib/core/protocol/admin/admin-status-protocol.ts';
import type { StartResponse } from '../src/lib/core/protocol/account/account-protocol.ts';
import { openPlace } from './group-page.ts';
import { listedAdmin, sayWhy, signIn } from './admin.ts';
import { goTo, menuAt } from './shell.ts';
import { accountMade } from './sign-in.ts';
import { totpCode, totpStep } from '../worker/account/totp.ts';
import { crampedTables, openFilter } from './tables.ts';
import { openTab } from './tabs.ts';

// Accounts (plan S27, Trevor 2026-10-30: "accounts should allow seeing all accounts as a base,
// and clicking into an account opens a modal for the details"): an admin sees every account in a
// table like Live games (Trevor, 2026-11-12), opens one, then clears its Profile, suspends it, signs
// it out everywhere, removes its username or deletes it, each with a reason its person reads.

/** Someone's account with a username, on `page`. */
async function someone(page: Page, testInfo: TestInfo) {
	const id = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
	const [email, name] = [`${testInfo.project.name}-accounts-${id}@example.com`, `acc${id}`];
	await signIn(page, email, name);
	return { email, name };
}

/** An admin's own browser, with nobody signed in yet. */
async function adminPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
	return (await browser.newContext({ ...testInfo.project.use })).newPage();
}

/** Finds the account by part of its username in the Accounts table, and opens it. */
async function openAccount(admin: Page, { email, name }: { email: string; name: string }) {
	const list = admin.getByTestId('admin-accounts');
	const popover = await openFilter(list, 'Username');
	await popover.getByLabel('Search Username', { exact: true }).fill(name.slice(1).toUpperCase());
	await popover.getByRole('button', { name: 'Close' }).tap();
	await expect(list.getByRole('rowheader')).toHaveCount(1);
	await list.getByRole('button', { name: email }).tap();
	const details = admin.getByRole('dialog', { name: email });
	await expect(details.getByTestId('admin-account-username')).toHaveText(name);
	return { list, details, row: (label: RegExp) => details.getByRole('button', { name: label }) };
}

test('an admin sees every account, opens one and signs it out, removes its username and deletes it', async ({
	page,
	browser
}, testInfo) => {
	const { email, name } = await someone(page, testInfo);
	const admin = await adminPage(browser, testInfo);
	// Signed out, the routes are not there at all, and the page says who it is for.
	expect((await admin.request.post('/api/admin/accounts/list', { data: {} })).status()).toBe(404);
	await admin.goto('/accounts');
	await expect(admin.getByText('Only admins can see accounts.')).toBeVisible();

	const adminEmail = listedAdmin(testInfo, 4);
	await signIn(admin, adminEmail);
	await goTo(admin, 'Admin', 'Accounts');
	await expect(admin).toHaveURL(/\/accounts$/);
	// Every account is listed with no filter on, the most recently used first: the admin's own,
	// just signed in, is on the first page whatever else the server holds.
	await expect(
		admin.getByTestId('admin-accounts').getByRole('button', { name: adminEmail })
	).toBeVisible();
	expect(await crampedTables(admin)).toEqual([]);

	const { details, row } = await openAccount(admin, { email, name });
	await expect(details).toContainText('On 1 device now');

	// Sign out everywhere: the person's device is signed out.
	await row(/^Sign out everywhere/).tap();
	await admin
		.getByRole('alertdialog', { name: 'Sign out every device?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(details).toContainText('On 0 devices now');
	const session = await page.evaluate(
		async () => (await (await fetch('/api/auth/session')).json()).user as unknown
	);
	expect(session).toBeNull();

	// Remove the username, as its person asked.
	await row(/^Remove the username/).tap();
	await sayWhy(admin, `Remove the username ${name}?`, 'Remove', 'None, they asked for it');
	await expect(details.getByTestId('admin-account-username')).toHaveText('None');

	// Delete it: it says when it will be erased and who did that, and nothing else can be done.
	await row(/^Delete the account/).tap();
	await sayWhy(admin, `Delete ${email}'s account?`, 'Delete');
	const closing = details.getByTestId('admin-account-closing');
	await expect(closing).toContainText('Will be deleted on');
	await expect(closing).toContainText('Spam, or attacks on the app');
	await expect(row(/^(Suspend|Delete the account|Give Pro)/)).toHaveCount(0);
	const headers = { Origin: new URL(page.url()).origin };
	const sent = await page.request.post('/api/auth/start', { data: { email }, headers });
	const { preview } = (await sent.json()) as StartResponse;
	const data = { email, code: preview?.code };
	const signingIn = await page.request.post('/api/auth/verify', { data, headers });
	expect(signingIn.status()).toBe(403);

	// Keep it: it is back as it was.
	await closing.getByRole('button', { name: 'Keep the account' }).tap();
	await admin
		.getByRole('alertdialog', { name: `Keep ${email}'s account?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(closing).toHaveCount(0);
	await expect(row(/^Delete the account/)).toBeVisible();

	await admin.context().close();
});

test('an admin deletes a reported group, and keeps it again from its report', async ({
	page,
	browser
}, testInfo) => {
	await someone(page, testInfo);
	const headers = { Origin: new URL(page.url()).origin };
	const send = async (path: string, data: object) =>
		(await page.request.post(path, { data, headers })).json() as Promise<{
			code: string;
			id: number;
		}>;
	const { code } = await send('/api/friends/groups/create', { name: 'Rude Circle' });
	const about = { kind: 'group', id: code };
	const words = { kind: 'removal', rule: 'spam', title: 'Adverts', body: 'All day' };
	const { id } = await send('/api/reports', { ...words, about });

	const admin = await adminPage(browser, testInfo);
	await signIn(admin, listedAdmin(testInfo, 17));
	await admin.goto(`/reports#${id}`);
	const row = (label: RegExp) =>
		admin.getByTestId('report-actions').getByRole('button', { name: label });
	await row(/^Delete the group/).tap();
	await sayWhy(admin, 'Delete the group Rude Circle?', 'Delete group');
	await expect(row(/^Keep the group Will be deleted on/)).toBeVisible();
	await expect(row(/^(Rename|Delete) the group/)).toHaveCount(0);
	await row(/^Keep the group/).tap();
	await admin
		.getByRole('alertdialog', { name: 'Keep the group Rude Circle?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(row(/^Delete the group/)).toBeVisible();
	await admin.context().close();

	// Its owner hears of both, one after the other.
	await page.goto('/groups');
	await expect(page.getByRole('dialog', { name: 'We deleted your group' })).toBeVisible();
	await page.getByRole('button', { name: 'Done' }).tap();
	await expect(page.getByRole('dialog', { name: 'Your group is back' })).toBeVisible();
});

test('an admin clears a profile and suspends its account, and the person is told why', async ({
	page,
	browser
}, testInfo) => {
	const { email, name } = await someone(page, testInfo);

	// A tag-line on their Profile, which their device sends to the account.
	await page.goto('/profile');
	await page.getByRole('button', { name: 'Edit tag-line' }).tap();
	const tagline = page.getByRole('dialog', { name: 'Tag-line', exact: true });
	await tagline.getByRole('textbox').fill('Something cruel');
	const kept = page.waitForResponse(
		(answer) => answer.url().endsWith('/api/account/sync') && answer.ok()
	);
	await tagline.getByRole('button', { name: 'Save' }).tap();
	await kept;

	const admin = await adminPage(browser, testInfo);
	await signIn(admin, listedAdmin(testInfo, 5));
	await admin.goto('/accounts');
	const { details, row } = await openAccount(admin, { email, name });

	// Clear a reported profile: the words leave the account, and the person's own device.
	await row(/^Clear .*'s profile/).tap();
	await sayWhy(admin, `Clear ${name}'s profile?`, 'Clear');
	await expect(row(/^Clear .*'s profile/)).toHaveCount(0);

	// Suspend it: the account says so, and so does the person's own app, until they press Done.
	await row(/^Suspend/).tap();
	await sayWhy(admin, `Suspend ${name}?`, 'Suspend');
	await expect(details.getByTestId('admin-account-suspended')).toContainText('Suspended until');
	await page.reload();
	const told = page.getByRole('dialog', { name: 'We cleared your profile' });
	await expect(told).toContainText('You sent adverts to strangers.');
	await told.getByRole('button', { name: 'Done' }).tap();
	const suspended = page.getByRole('dialog', { name: 'Your account is suspended' });
	await expect(suspended).toContainText('Spam, or attacks on the app');
	await suspended.getByRole('button', { name: 'Done' }).tap();
	await expect(suspended).toBeHidden();
	await expect(page.getByTestId('flavour-text')).toHaveText('None');
	await page.reload();
	await expect(page.getByTestId('flavour-text')).toHaveText('None');
	await expect(suspended).toBeHidden();

	// What was done is on the account.
	await row(/^What admins did/).tap();
	const acts = admin.getByRole('dialog', { name: 'What admins did' });
	await expect(acts.getByRole('listitem')).toHaveCount(2);
	await acts.getByRole('button', { name: 'Close' }).tap();
	await details.getByRole('button', { name: 'Lift' }).tap();
	await admin
		.getByRole('alertdialog', { name: `Lift ${name}'s suspension?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(details.getByTestId('admin-account-suspended')).toHaveCount(0);

	// A nightly copy that failed: its warning stays on the row.
	await admin.route('**/api/admin/status', async (route) => {
		const answer = await route.fetch();
		const status = (await answer.json()) as AdminStatus;
		await route.fulfill({ json: { ...status, copies: { health: 'late' } } satisfies AdminStatus });
	});
	await admin.goto('/server');
	await expect(admin.getByRole('tab', { name: 'Backups 1' })).toBeVisible();

	await admin.context().close();
});

// Trevor, 2026-12-27: "log all admin actions and sources (user, api, etc)". What each action
// records is tested in worker/admin-log.test.ts.
test('the admin log says who did what and how, and filters', async ({
	page,
	browser
}, testInfo) => {
	const { email, name } = await someone(page, testInfo);
	const admin = await adminPage(browser, testInfo);
	await signIn(admin, listedAdmin(testInfo, 30));
	await goTo(admin, 'Admin', 'Accounts');
	const { details, row } = await openAccount(admin, { email, name });
	await row(/^Sign out everywhere/).tap();
	await admin
		.getByRole('alertdialog', { name: 'Sign out every device?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(details).toContainText('On 0 devices now');

	await admin.goto('/server');
	await goTo(admin, 'Admin', 'Admin Log');
	const log = admin.getByTestId('admin-log');
	const done = log.getByRole('button', { name: 'Signed out everywhere' });
	await expect(done.first()).toBeVisible();
	expect(await crampedTables(admin)).toEqual([]);
	const sources = await openFilter(log, 'Source');
	await sources.getByLabel('Signed in', { exact: true }).tap();
	await sources.getByRole('button', { name: 'Close' }).tap();
	const about = await openFilter(log, 'About');
	await about.getByLabel('Search About', { exact: true }).fill(name);
	await about.getByRole('button', { name: 'Close' }).tap();
	await expect(log.getByRole('rowheader')).toHaveCount(1);

	// A row opens the rest of it, with the account one press away.
	await done.tap();
	const entry = admin.getByRole('dialog', { name: 'Signed out everywhere' });
	await expect(entry).toContainText('Signed in');
	await entry.getByRole('link', { name }).tap();
	await expect(admin.getByTestId('admin-account-username')).toHaveText(name);

	await admin.context().close();
});

// Trevor, 2026-12-23: "reward community members or certain groups of members for contributing with
// free access to higher level tiers". What given Pro is worth is tested in worker/admin.test.ts.
test('an admin gives two people Pro for the same thing, and takes it back from the group', async ({
	page,
	browser
}, testInfo) => {
	const other = `oth${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`;
	await page.goto('/account');
	await accountMade(page, `${testInfo.project.name}-${other}@example.com`, other);
	const { name } = await someone(page, testInfo);
	const thanks = `Testing ${name}`;
	const admin = await adminPage(browser, testInfo);
	await signIn(admin, listedAdmin(testInfo, 18));
	await admin.goto('/accounts');
	await admin.getByRole('tab', { name: 'Given Pro' }).tap();
	const given = admin.getByTestId('given-pro');
	await given.getByRole('button', { name: 'Give Pro', exact: true }).tap();
	const sheet = admin.getByTestId('give-pro');
	await sheet.getByRole('combobox', { name: 'What it thanks them for' }).fill(thanks);
	await sheet.getByText('1 year', { exact: true }).tap();
	for (const each of [other, name]) {
		await sheet.getByLabel('Find people', { exact: true }).fill(each.toUpperCase());
		await sheet.getByRole('checkbox', { name: each }).tap();
	}
	await sheet.getByRole('button', { name: 'Give 2 people Pro' }).tap();
	await expect(sheet).toBeHidden();
	const group = given.getByRole('button', { name: thanks });
	await expect(group).toContainText('2');

	// The person is told once, and their Account page has the plan and its last day.
	await page.goto('/account');
	const told = page.getByRole('dialog', { name: 'You have Pro, on us' });
	await expect(told).toContainText(thanks);
	await told.getByRole('button', { name: 'Done' }).tap();
	await expect(told).toBeHidden();
	await expect(page.getByTestId('account-type')).toContainText('Pro. Free until');

	// The whole group at once: it leaves the list, and the plan leaves the account.
	await group.tap();
	await expect(admin.getByTestId('given-pro-people').getByRole('listitem')).toHaveCount(2);
	await admin.getByRole('button', { name: 'Take all back' }).tap();
	await admin
		.getByRole('alertdialog', { name: 'Take Pro back from 2 people?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(group).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('dialog', { name: 'The Pro we gave you has ended' })).toBeVisible();
	await expect(page.getByTestId('account-type')).toContainText('Free Forever');

	await admin.context().close();
});

// Trevor, 2026-12-24: "Player groups as well, but we can limit number of free licenses they have".
// Who may do what is tested in worker/friends/licenses.test.ts; here, the screens of all three.
test('an admin gives a player group licenses, its owner gives one out, and the member gives it back', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const owner = await someone(page, testInfo);
	const from = (at: Page) => ({ Origin: new URL(at.url()).origin });
	const ask = async (at: Page, action: string, data: object) =>
		(await at.request.post(`/api/friends/groups/${action}`, { headers: from(at), data })).json();
	const { code } = await ask(page, 'create', { name: `Cafe ${owner.name}` });
	const theirs = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	const member = await someone(theirs, testInfo);
	await ask(theirs, 'join', { code });
	const { requests } = await ask(page, 'members', { code });
	await ask(page, 'approve', { code, id: requests[0].id });

	const admin = await adminPage(browser, testInfo);
	await signIn(admin, listedAdmin(testInfo, 15));
	await admin.goto('/accounts');
	await admin.getByRole('tab', { name: 'Given Pro' }).tap();
	const given = admin.getByTestId('given-pro');
	await given.getByRole('button', { name: 'Give Pro', exact: true }).tap();
	const sheet = admin.getByTestId('give-pro');
	await sheet.getByText('A player group', { exact: true }).tap();
	await sheet.getByRole('combobox', { name: 'What it thanks them for' }).fill('Testing');
	await sheet.getByLabel('The group’s join code').fill(code);
	await expect(sheet.getByTestId('give-pro-group')).toContainText(`Owner: ${owner.name}`);
	await sheet.getByRole('button', { name: 'Give 1 license' }).tap();
	await expect(sheet).toBeHidden();
	const listed = given.getByRole('button', { name: `Cafe ${owner.name}` });
	await expect(listed).toContainText('0 of 1 in use');

	// The owner gives it to the member, and has none left for themselves.
	await page.goto(`/groups/${code}`);
	await openPlace(page, 'About and rules');
	const pro = (name: string) => page.getByRole('checkbox', { name: `Pro for ${name}` });
	const row = page
		.getByTestId('group-members')
		.getByRole('listitem')
		.filter({ hasText: member.name });
	await row.locator('[data-scope="switch"][data-part="control"]').tap();
	await expect(page.getByTestId('group-licenses')).toContainText('1 of 1 in use');
	await expect(pro(member.name)).toBeChecked();
	await expect(pro(owner.name)).toBeDisabled();

	// The member is told whose it is and who sees it, and gives it back on the group's page.
	await theirs.goto(`/groups/${code}`);
	const told = theirs.getByRole('dialog', { name: `You have Pro from Cafe ${owner.name}` });
	await expect(told).toContainText('can see that you have it');
	await told.getByRole('button', { name: 'Done' }).tap();
	await openPlace(theirs, 'About and rules');
	const mine = theirs.getByTestId('group-pro');
	await mine.getByRole('button', { name: 'Give it back' }).tap();
	await theirs.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(mine).toHaveCount(0);
	await page.reload();
	await openPlace(page, 'About and rules');
	await expect(pro(member.name)).not.toBeChecked();

	// The admin takes them all back.
	await listed.tap();
	await admin.getByRole('button', { name: 'Take all back' }).tap();
	await admin.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(listed).toHaveCount(0);
	await Promise.all([admin.context().close(), theirs.context().close()]);
});

test('an account that is not an admin gets no Accounts', async ({ page }, testInfo) => {
	await signIn(page, `${testInfo.project.name}-not-admin-${Date.now().toString(36)}@example.com`);
	expect(
		(
			await page.request.post('/api/admin/accounts/list', {
				data: {},
				headers: { Origin: new URL(page.url()).origin }
			})
		).status()
	).toBe(404);
	await expect((await menuAt(page, 'You')).getByRole('tab', { name: 'Admin' })).toHaveCount(0);
	await page.goto('/accounts');
	await expect(page.getByText('Only admins can see accounts.')).toBeVisible();
});

// Trevor, 2026-12-22: "a second step for admins". What each code does is tested in
// worker/account/second-step.test.ts; here, the screens, on an admin account of its own that is
// deleted at the end, so a retry takes another.
test('an admin sets up a second step, and a new sign-in enters it before the admin pages', async ({
	page,
	browser
}, testInfo) => {
	const email = listedAdmin(testInfo, 10 + testInfo.retry);
	await signIn(page, email);
	const status = page.getByTestId('account-second-step');
	await expect(status).toHaveText('Not set up. Admin pages need it.');
	await page.getByRole('button', { name: 'Set up', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Second step' });
	await expect(
		dialog.getByRole('img', { name: 'QR code for your authenticator app' })
	).toBeVisible();
	const key = (await dialog.getByTestId('second-step-key').textContent())!;
	await dialog.getByLabel('Code from the app').fill(await totpCode(key, totpStep(Date.now())));
	const saved = page.getByRole('dialog', { name: 'Your backup codes' });
	const listed = saved.getByTestId('backup-codes').getByRole('listitem');
	await expect(listed).toHaveCount(10);
	const codes = await listed.allTextContents();
	await saved.getByRole('button', { name: "I've saved them" }).tap();
	await expect(status).toHaveText('On, with an authenticator app');

	// Signed in again: the menu still has the admin pages, which ask for the step.
	await page.getByRole('button', { name: 'Sign out', exact: true }).first().tap();
	await signIn(page, email);
	await expect(status).toHaveText('Not entered on this device yet');
	await goTo(page, 'Admin', 'Accounts');
	await page.getByRole('button', { name: 'Enter code' }).tap();
	await dialog.getByLabel('Code from the app').fill('000000');
	await expect(dialog.getByTestId('second-step-error')).toContainText('That code isn’t right');
	await dialog.getByRole('button', { name: 'Use a backup code' }).tap();
	await dialog.getByLabel('Backup code', { exact: true }).fill(codes[0]);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId('admin-accounts')).toBeVisible();

	// Deleting someone asks for a code again (Trevor, 2026-12-27); no code works twice, so this is
	// the app's next one.
	const other = await adminPage(browser, testInfo);
	const person = await someone(other, testInfo);
	await other.context().close();
	await page.reload();
	const { details, row } = await openAccount(page, person);
	await row(/^Delete the account/).tap();
	const title = `Delete ${person.name}'s account?`;
	const sheet = page.getByRole('dialog', { name: title });
	const next = await totpCode(key, totpStep(Date.now()) + 1);
	await sheet.getByLabel('Code from your authenticator app').fill(next);
	await sayWhy(page, title, 'Delete');
	await expect(details.getByTestId('admin-account-closing')).toBeVisible();

	// Replacing the step asks for a code of the app in use first.
	await page.goto('/account');
	await page.getByRole('button', { name: 'Set up a new app' }).tap();
	await dialog.getByRole('button', { name: 'Use a backup code' }).tap();
	await dialog.getByLabel('Backup code', { exact: true }).fill(codes[1]);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog.getByTestId('second-step-key')).toBeVisible();
	await dialog.getByRole('button', { name: 'Cancel' }).tap();

	await page.getByRole('button', { name: 'Delete account' }).tap();
	const deleting = page.getByRole('alertdialog', { name: 'Delete your account?' });
	const id = (await page.getByTestId('account-id').textContent()) ?? '';
	await deleting.getByLabel(`Type ${id} to confirm`).fill(id);
	await deleting.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('sign-in')).toBeVisible();
});

test('an admin sees what each account used and what it cost', async ({
	page,
	browser
}, testInfo) => {
	const { email, name } = await someone(page, testInfo);
	// The first code went to an address with no account yet; this one is the account's.
	const origin = new URL(page.url()).origin;
	const asked = await page.request.post('/api/auth/start', {
		headers: { Origin: origin },
		data: { email }
	});
	expect(asked.ok()).toBe(true);
	const admin = await adminPage(browser, testInfo);
	await signIn(admin, listedAdmin(testInfo, 31));
	await admin.goto('/accounts');
	await openTab(admin, 'Usage');
	const usage = admin.getByTestId('account-usage');
	expect(await crampedTables(admin)).toEqual([]);

	await usage.getByRole('button', { name, exact: true }).tap();
	const details = admin.getByRole('dialog', { name });
	await expect(details).toContainText('Usage in ');
	await expect(details.getByRole('listitem').filter({ hasText: 'Emails to them' })).toContainText(
		'Under 1¢'
	);
	await details.getByRole('button', { name: 'Open account' }).tap();
	await expect(admin.getByTestId('admin-account-username')).toHaveText(name);

	// From the account, the same numbers.
	await admin.getByRole('button', { name: /^Usage this month/ }).tap();
	await expect(admin.getByRole('dialog', { name })).toContainText('Last six months');
});

test('an admin sees who may be under attack, and says it looks fine', async ({
	page,
	browser
}, testInfo) => {
	const { email, name } = await someone(page, testInfo);
	const headers = { Origin: new URL(page.url()).origin };
	for (let i = 0; i < 11; i++)
		await page.request.post('/api/auth/password', {
			headers,
			data: { email, password: 'a guess' }
		});

	const admin = await adminPage(browser, testInfo);
	await signIn(admin, listedAdmin(testInfo, 32));
	await admin.goto('/reports');
	await openTab(admin, 'Worth a look');
	const row = admin.getByTestId('account-signs').getByRole('row').filter({ hasText: name });
	await expect(row).toContainText('11 refused sign-ins');
	expect(await crampedTables(admin)).toEqual([]);
	await row.getByRole('button', { name: 'May be under attack' }).tap();
	const details = admin.getByRole('dialog', { name });
	await details.getByRole('button', { name: 'Looks fine' }).tap();
	await expect(details.getByTestId('usage-sign')).toHaveCount(0);
	await details.getByRole('button', { name: 'Close' }).tap();
	await expect(row).toHaveCount(0);

	// The numbers stay, and the way to the account.
	await admin.goto('/accounts');
	await openTab(admin, 'Usage');
	await admin.getByTestId('account-usage').getByRole('button', { name, exact: true }).tap();
	await expect(details).toContainText('Sign-ins refused');
	await expect(details.getByRole('definition').filter({ hasText: '11' })).toBeVisible();
});
