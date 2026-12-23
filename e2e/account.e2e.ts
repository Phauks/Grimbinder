import { SESSION_COOKIE } from '../src/lib/features/account/account-protocol.ts';
import { expect, test, type Page } from '@playwright/test';
import { openMenu, openSettingsDialog } from './shell.ts';
import { listedAdmin, signIn } from './admin.ts';
import { openTheme } from './theme.ts';
import { BRAND } from '../src/lib/core/brand.ts';
import { newUsername, previewCode, signInWithCode as signInWith } from './sign-in.ts';

// Local runs use the preview email sender: no email is sent and the code is shown on screen.
const homebrew = [
	{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
	'washerwoman',
	'chef',
	'saint',
	'poisoner',
	'imp'
];

// Sign-in attempts are limited per network address; each test gets its own, so the file
// doesn't run into the limit (on Cloudflare the header is always set by Cloudflare).
test.beforeEach(async ({ page }) => {
	const part = () => Math.floor(Math.random() * 254) + 1;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });
});

function uniqueEmail(name: string): string {
	return `${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** This device signs out from its own row in Devices on the Account page (2026-10-22). */
async function signOut(page: Page) {
	await page.goto('/account');
	await page
		.getByTestId('devices-table')
		.getByRole('button', { name: /^Sign out .*\(this device\)$/ })
		.tap();
}

/** Signs in on the Account page with an emailed code, making the account if it is new. */
async function signInWithCode(page: Page, email: string) {
	await page.goto('/account');
	await signInWith(page, email);
	await expect(page.getByTestId('account-email')).toHaveText(email);
}

/** A new account accepts the privacy policy before it is made (Trevor, 2026-10-18). */
async function acceptPrivacy(page: Page) {
	const dialog = page.getByRole('alertdialog', { name: 'Privacy policy' });
	await expect(dialog).toContainText(
		'To create your account, accept the Terms and Privacy policy.'
	);
	await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await dialog
		.getByText('I am 13 or over and accept the Terms and Privacy policy', { exact: true })
		.tap();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
}

test('signing in with an emailed code, then signing out', async ({ page }) => {
	const email = uniqueEmail('code');
	await page.goto('/account');
	// The email first, then Next (Trevor, 2026-12-18): a new address is offered an account.
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('button', { name: 'Next' }).tap();
	await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
	await expect(page.getByTestId('sign-in-address')).toHaveText(email);
	await expect(page.getByRole('link', { name: 'Read the Privacy policy' })).toHaveAttribute(
		'href',
		'/privacy'
	);
	// A new account accepts the Privacy policy before it is made (Trevor, 2026-10-18).
	const create = page.getByRole('button', { name: 'Create account' });
	await page
		.getByText('I am 13 or over and accept the Terms and Privacy policy', { exact: true })
		.tap();
	await expect(create).toBeDisabled();
	// And picks a username (Trevor, 2026-12-22), by the same rules as changing one.
	const username = newUsername();
	const naming = page.getByLabel('Username', { exact: true });
	await naming.fill('no spaces');
	await expect(create).toBeDisabled();
	await naming.fill(username);
	await create.tap();
	// A wrong code says so; the last digit of the right one signs in, with no button.
	const field = page.getByLabel(`Code sent to ${email}`);
	await expect(field).toHaveAttribute('autocomplete', 'one-time-code');
	await expect(page.getByRole('button', { name: /^New code in 0:\d\d$/ })).toBeDisabled();
	await field.fill('000000');
	await expect(page.getByRole('status').filter({ hasText: 'not right' })).toBeVisible();
	await page.getByRole('button', { name: 'Clear code' }).tap();
	await field.fill(await previewCode(page));
	await expect(page.getByTestId('account-email')).toHaveText(email);
	await expect(page.getByTestId('account-username')).toHaveText(username);
	await expect(page.getByRole('alertdialog', { name: 'Privacy policy' })).toHaveCount(0);
	await signOut(page);

	// Known now: Welcome back, with only a code, as the account has no password.
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('button', { name: 'Next' }).tap();
	await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Use my password' })).toHaveCount(0);
	// Change goes back to the email, keeping what was typed.
	await page.getByRole('button', { name: 'Change email' }).tap();
	await expect(page.getByLabel('Email address')).toHaveValue(email);
	// Accepted once: signing in again doesn't ask.
	expect(await signInWith(page, email)).toBe('signed-in');
	await expect(page.getByTestId('account-email')).toHaveText(email);
	// The session survives a reload: it's a cookie the page can't read.
	await page.reload();
	await expect(page.getByTestId('account-email')).toHaveText(email);
	expect(await page.evaluate(() => document.cookie)).not.toContain(SESSION_COOKIE);
	// Devices are rows; this device signs out from its own row or the card at the top.
	const devices = page.getByTestId('devices-table');
	await expect(devices.getByText('(this device)')).toBeVisible();
	// A rough place per device and when it was last used.
	await expect(devices.getByText(/, last used /).first()).toBeVisible();
	const own = devices.getByRole('button', { name: /^Sign out .*\(this device\)$/ });
	await expect(own).toBeEnabled();
	// Signing out is a text button, not the trash can (Trevor, 2026-10-18).
	await expect(own).toHaveText('Sign out');
	// Sign out other devices sits in the section's header; Delete account has a section of its own.
	await expect(page.getByRole('button', { name: 'Sign out other devices' })).toBeDisabled();
	await expect(page.getByRole('heading', { name: 'Delete account' })).toBeVisible();
	// A plain Sign out beside who is signed in (Trevor, 2026-12-18).
	await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toHaveCount(1);

	await signOut(page);
	await expect(page.getByLabel('Email address')).toBeVisible();
});

test('a sign-in link signs in and keeps its token out of the address', async ({
	page,
	context
}) => {
	const email = uniqueEmail('link');
	await page.goto('/account');
	const username = newUsername();
	const link = await page.evaluate(
		async (asked) => {
			const response = await fetch('/api/auth/start', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(asked)
			});
			return (await response.json()).preview.link as string;
		},
		{ email, username }
	);
	expect(new URL(link).search).toBe('');
	// Like tapping the link in an email: it opens in a new tab of the same browser.
	const opened = await context.newPage();
	await opened.goto(link);
	await acceptPrivacy(opened);
	await expect(opened.getByTestId('account-email')).toHaveText(email);
	// The username was picked before the email was sent, so the link's account has it too.
	await expect(opened.getByTestId('account-username')).toHaveText(username);
	expect(opened.url()).not.toContain('signin=');
});

/** Names of the scripts saved to the signed-in profile. */
async function profileScriptNames(page: Page): Promise<string[]> {
	return page.evaluate(async () => {
		const { docs } = await (await fetch('/api/account/docs/script')).json();
		return (docs as { deleted: boolean; body?: { name?: string } }[])
			.filter((doc) => !doc.deleted)
			.map((doc) => doc.body?.name ?? '');
	});
}

/** How many documents of `kind` the signed-in profile holds. */
async function profileDocCount(page: Page, kind: string): Promise<number> {
	return page.evaluate(async (kind) => {
		const { docs } = await (await fetch(`/api/account/docs/${kind}`)).json();
		return (docs as { deleted: boolean }[]).filter((doc) => !doc.deleted).length;
	}, kind);
}

// Scripts are managed in the Library (Trevor, 2026-10-18); the profile keeps them in sync.
test(
	'scripts added on the device are saved to the profile',
	{ tag: '@data-check' },
	async ({ page }) => {
		await page.goto('/library');
		await page.getByRole('button', { name: 'Import', exact: true }).tap();
		const paste = page.getByRole('dialog', { name: 'Import', exact: true });
		await paste.getByLabel('Link or JSON').fill(JSON.stringify(homebrew));
		await paste.getByRole('button', { name: 'Confirm' }).tap();
		await expect(page.getByTestId('script-details-name')).toHaveText('Storm Front');

		await signInWithCode(page, uniqueEmail('scripts'));
		// The first sign-in on this device offers what it already has (sync plan step 2).
		const offer = page.getByRole('alertdialog', {
			name: "Add this device's data to your account?"
		});
		await expect(
			offer.getByRole('checkbox', { name: '1 script', includeHidden: true })
		).toBeChecked();
		await offer.getByRole('button', { name: 'Confirm' }).tap();
		await expect.poll(() => profileScriptNames(page)).toContain('Storm Front');
		// The Account page no longer lists scripts.
		await expect(page.getByTestId('profile-scripts')).toHaveCount(0);

		// Adding a script while signed in saves it straight away.
		await page.goto('/library');
		await page.getByRole('button', { name: 'Import', exact: true }).tap();
		const again = page.getByRole('dialog', { name: 'Import', exact: true });
		await again
			.getByLabel('Link or JSON')
			.fill(JSON.stringify([{ id: '_meta', name: 'Second Wind' }, ...homebrew.slice(1)]));
		const saving = page.waitForResponse(
			(r) => r.url().endsWith('/api/account/sync') && r.request().method() === 'POST'
		);
		await again.getByRole('button', { name: 'Confirm' }).tap();
		await expect(page.getByTestId('script-details-name')).toHaveText('Second Wind');
		expect((await saving).status()).toBe(200);
		await expect.poll(() => profileScriptNames(page)).toContain('Second Wind');
	}
);

/** Adds a pasted script in the Library. */
async function addScript(page: Page, name: string) {
	await page.goto('/library');
	await page.getByRole('button', { name: 'Import', exact: true }).tap();
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	await paste
		.getByLabel('Link or JSON')
		.fill(JSON.stringify([{ id: '_meta', name }, ...homebrew.slice(1)]));
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('script-details-name')).toHaveText(name);
}

const libraryRow = (page: Page, name: string) =>
	page.getByTestId('library-table').getByRole('button', { name: new RegExp(`^${name}`) });

async function scriptsSwitch(page: Page) {
	await openSettingsDialog(page);
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await dialog
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Data' })
		.tap();
	return {
		dialog,
		input: dialog.getByRole('checkbox', {
			name: 'Sync scripts with your account',
			includeHidden: true
		}),
		label: dialog.getByText('Sync scripts with your account', { exact: true })
	};
}

/** A board look and a size, as this device saved them. */
const savedLooks = (page: Page) =>
	page.evaluate(() => ({
		ghostVote: JSON.parse(localStorage.getItem('grim.boardLooks') ?? '{}').usedGhostVote,
		textScale: JSON.parse(localStorage.getItem('grim-games:preferences:v1') ?? '{}').textScale
	}));

async function strikeGhostVotes(page: Page, on: boolean) {
	// A board look, in Theme (Trevor, 2026-11-18).
	const settings = await openTheme(page, 'Board');
	const strike = settings.getByRole('checkbox', {
		name: 'Strike through used ghost votes',
		includeHidden: true
	});
	if ((await strike.isChecked()) !== on) {
		await settings.getByText('Strike through used ghost votes', { exact: true }).tap();
	}
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
}

// Settings follow the account, sizes stay with each device (Trevor, 2026-11-09: settings
// profiles removed for "A: Remove, sizes per device").
test(
	'settings sync between two devices, each keeping its own sizes',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		const email = uniqueEmail('settings');
		const other = await browser.newContext({ ...testInfo.project.use });
		const second = await other.newPage();
		const part = () => Math.floor(Math.random() * 254) + 1;
		await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });
		// The second device reads bigger text.
		await second.addInitScript(() => {
			if (!localStorage.getItem('grim-games:preferences:v1'))
				localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ textScale: 1.3 }));
		});

		// The first device to sign in fills the account.
		await signInWithCode(page, email);
		await expect.poll(() => profileDocCount(page, 'settings')).toBe(1);
		await strikeGhostVotes(page, true);

		// The second takes the account's settings and keeps its own text size.
		await signInWithCode(second, email);
		await expect.poll(() => savedLooks(second)).toEqual({ ghostVote: 'struck', textScale: 1.3 });

		// A change there comes back; the first device's text size is untouched.
		await strikeGhostVotes(second, false);
		await expect
			.poll(async () => {
				await page.reload();
				return savedLooks(page);
			})
			.toEqual({ ghostVote: 'hollow', textScale: 1 });
		await other.close();
	}
);

test(
	'settings still reach a new account when the page closed before they were kept to send',
	{ tag: '@data-check' },
	async ({ page }) => {
		// The device is linked to the account, but its settings were never queued: what leaving
		// the page right after signing in can do.
		await page.route('**/api/account/sync', (route) => route.abort());
		await signInWithCode(page, uniqueEmail('linked'));
		await page.evaluate(async () => {
			const { user } = await (await fetch('/api/auth/session')).json();
			localStorage.setItem('grim-games:settings-linked', user.id);
		});
		expect(await profileDocCount(page, 'settings')).toBe(0);
		await page.unroute('**/api/account/sync');
		await page.reload();
		await expect.poll(() => profileDocCount(page, 'settings')).toBe(1);
	}
);

// Account sync (Storage thread's plan, Trevor 2026-10-18): one account, two devices, kept in step.
test(
	'scripts sync between two devices, unless a device turns it off',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		const email = uniqueEmail('sync');
		const other = await browser.newContext({ ...testInfo.project.use });
		const second = await other.newPage();
		const part = () => Math.floor(Math.random() * 254) + 1;
		await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });

		await signInWithCode(page, email);
		await addScript(page, 'Storm Front');
		await expect.poll(() => profileScriptNames(page)).toContain('Storm Front');

		// The second device gets it when it signs in, without adding anything itself.
		await signInWithCode(second, email);
		await second.goto('/library');
		await expect(libraryRow(second, 'Storm Front')).toBeVisible();

		// And sends its own back.
		await addScript(second, 'Second Wind');
		await expect.poll(() => profileScriptNames(second)).toContain('Second Wind');
		await page.goto('/library');
		await expect(libraryRow(page, 'Second Wind')).toBeVisible();

		// Switched off on the second device: it no longer takes the first device's changes.
		await second.goto('/');
		const off = await scriptsSwitch(second);
		await expect(off.input).toBeChecked();
		await off.label.tap();
		await expect(off.input).not.toBeChecked();
		await addScript(page, 'Third Rain');
		await expect.poll(() => profileScriptNames(page)).toContain('Third Rain');
		await second.goto('/library');
		await expect(libraryRow(second, 'Second Wind')).toBeVisible();
		await expect(libraryRow(second, 'Third Rain')).toHaveCount(0);

		// Back on: it catches up on everything it skipped.
		const on = await scriptsSwitch(second);
		await on.label.tap();
		await expect(on.input).toBeChecked();
		await second.goto('/library');
		await expect(libraryRow(second, 'Third Rain')).toBeVisible();
		await other.close();
	}
);

test('deleting the account signs out and removes it', async ({ page }) => {
	const email = uniqueEmail('delete');
	await signInWithCode(page, email);
	const id = (await page.getByTestId('account-id').textContent()) ?? '';
	// A labelled red button, not the trash icon (Trevor, 2026-10-18).
	await page.getByRole('button', { name: 'Delete account' }).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Delete your account?' });
	// Confirm waits for the account ID typed out (case and outer spaces don't matter).
	const field = confirm.getByLabel(`Type ${id} to confirm`);
	await expect(confirm.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await field.fill(id.slice(0, -1));
	await expect(confirm.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await field.fill(` ${id.toUpperCase()} `);
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByLabel('Email address')).toBeVisible();
	const session = await page.evaluate(async () => (await fetch('/api/auth/session')).json());
	expect(session.user).toBeNull();
});

// GDPR review (Trevor, 2026-12-22): a copy of your data is all of it, and deleting the account
// takes what it sent with it.
test(
	'my data holds what is kept outside the account, and deleting the account deletes its reports',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		await signInWithCode(page, uniqueEmail('everything'));
		const call = (path: string, method = 'GET', body?: unknown) =>
			page.evaluate(
				async ([url, how, sent]) => {
					const response = await fetch(url as string, {
						method: how as string,
						...(sent === undefined
							? {}
							: { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sent) })
					});
					return response.json();
				},
				[path, method, body] as const
			);
		const title = `Dusk is late ${Date.now()}`;
		await call('/api/reports', 'POST', {
			kind: 'bug',
			title,
			body: 'The night starts twice.',
			contact: 'me@example.com',
			script: JSON.stringify(homebrew),
			scriptName: 'Storm Front'
		});
		const itemTitle = `Bad item ${Date.now()}`;
		await call('/api/reports', 'POST', {
			kind: 'workshop',
			title: itemTitle,
			body: 'Not suitable.',
			contact: 'me@example.com'
		});
		const holeTitle = `Hole ${Date.now()}`;
		await call('/api/reports', 'POST', {
			kind: 'security',
			title: holeTitle,
			body: 'How to get in.'
		});
		await call('/api/friends/groups/create', 'POST', { name: 'Tuesday table' });

		const data = await call('/api/account/export');
		expect(data.reports).toHaveLength(3);
		expect(data.reports).toContainEqual(
			expect.objectContaining({
				title,
				contact: 'me@example.com',
				script: JSON.stringify(homebrew)
			})
		);
		expect(data.groups).toEqual([expect.objectContaining({ name: 'Tuesday table' })]);
		expect(data).toMatchObject({
			apiKeys: [],
			friends: { friends: [], blocked: [], notifications: [] },
			scheduledGames: [],
			workshop: { published: [], favourites: [] }
		});
		expect(JSON.stringify(data)).not.toMatch(/secret|p256dh/i);

		// Someone else signed in sees the bug until the account goes, and never the reports about an
		// item and a security problem, which only the admins and their sender read.
		const other = await browser.newContext({ ...testInfo.project.use });
		const reader = await other.newPage();
		await signInWithCode(reader, uniqueEmail('reader'));
		const titles = () =>
			reader.evaluate(async () => {
				const list = await (await fetch('/api/reports')).json();
				return (list.reports as { title: string }[]).map((r) => r.title);
			});
		const seen = await titles();
		expect(seen).toContain(title);
		expect(seen).not.toContain(itemTitle);
		expect(seen).not.toContain(holeTitle);
		expect(await call('/api/account', 'DELETE', {})).toEqual({ ok: true });
		expect(await titles()).not.toContain(title);
		await other.close();
		// The open report about an item stays for the admins, no longer from an account.
		const adminContext = await browser.newContext({ ...testInfo.project.use });
		const admin = await adminContext.newPage();
		await signIn(admin, listedAdmin(testInfo, 7));
		const left = await admin.evaluate(async () => {
			const list = await (await fetch('/api/reports')).json();
			return list.reports as { title: string; fromAccount?: boolean; contact?: string }[];
		});
		expect(left.map((r) => r.title)).not.toContain(title);
		const item = left.find((r) => r.title === itemTitle);
		expect(item).toBeDefined();
		expect(item).not.toHaveProperty('fromAccount');
		expect(item).not.toHaveProperty('contact');
		await adminContext.close();
	}
);

test('account changes are refused from other sites', async ({ page }) => {
	await page.goto('/account');
	const status = await page.evaluate(async () => {
		// A form post from another site arrives without a JSON body.
		const response = await fetch('/api/account', { method: 'DELETE' });
		return response.status;
	});
	expect(status).toBe(403);
});

test('the account id is a chain of words that stays when the username and email change', async ({
	page
}) => {
	const email = uniqueEmail('change');
	await signInWithCode(page, email);
	const idOf = () =>
		page.evaluate(async () => (await (await fetch('/api/auth/session')).json()).user.id as string);
	const id = await idOf();
	expect(id).toMatch(/^[a-z]+(-[a-z]+){4}$/);
	// Shown on the page, with no way to edit it.
	await expect(page.getByTestId('account-id')).toHaveText(id);
	await expect(page.getByRole('button', { name: 'Copy account ID' })).toBeVisible();

	// A unique username, changed at any time.
	const name = `ann${Date.now().toString(36)}`;
	await page.getByRole('button', { name: 'Change username' }).tap();
	const naming = page.getByRole('dialog', { name: 'Change username' });
	await naming.getByLabel('Username').fill(name);
	await naming.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('account-username')).toHaveText(name);

	// A new email: a code goes to the new address, then the account moves to it.
	const next = uniqueEmail('moved');
	await page.getByRole('button', { name: 'Change email' }).tap();
	const moving = page.getByRole('dialog', { name: 'Change email' });
	await moving.getByLabel('New email address').fill(next);
	await moving.getByRole('button', { name: 'Send code' }).tap();
	await expect(moving.getByTestId('change-email-preview')).toContainText('Your code is');
	const code = /(\d{6})/.exec(
		(await moving.getByTestId('change-email-preview').textContent()) ?? ''
	)![1];
	await moving.getByLabel(`Code sent to ${next}`).fill(code);
	await moving.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('account-email')).toHaveText(next);
	expect(await idOf()).toBe(id);
	await expect(page.getByTestId('account-id')).toHaveText(id);

	// The old address no longer signs in to this account: it makes a new one.
	await signOut(page);
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('button', { name: 'Next' }).tap();
	// Usernames are unique, ignoring case: a taken one is said before a code is sent.
	await page.getByLabel('Username', { exact: true }).fill(name.toUpperCase());
	await page
		.getByText('I am 13 or over and accept the Terms and Privacy policy', { exact: true })
		.tap();
	await page.getByRole('button', { name: 'Create account' }).tap();
	await expect(
		page.getByRole('status').filter({ hasText: 'That username is taken.' })
	).toBeVisible();
	await signInWithCode(page, email);
	expect(await idOf()).not.toBe(id);
	// So does changing it.
	await page.getByRole('button', { name: 'Change username' }).tap();
	await naming.getByLabel('Username').fill(name.toUpperCase());
	await naming.getByRole('button', { name: 'Confirm' }).tap();
	await expect(naming.getByRole('status')).toHaveText('That username is taken.');
});

// Profile and Account on one page (Trevor, 2026-12-18, A): Profile in the menu, and the
// account one button away under the seat.
test('Profile in the menu shows who is signed in, and Account opens its settings', async ({
	page
}) => {
	const email = uniqueEmail('menu');
	await signInWithCode(page, email);
	await page.goto('/library');
	await (await openMenu(page)).getByRole('link', { name: 'Profile', exact: true }).tap();
	await expect(page).toHaveURL(/\/profile$/);
	const card = page.getByTestId('profile-account');
	await expect(card).toContainText(email);
	await card.getByRole('button', { name: 'Account', exact: true }).tap();
	const sheet = page.getByRole('dialog', { name: 'Account', exact: true });
	await expect(sheet.getByTestId('account-email')).toHaveText(email);

	await signOut(page);
	await expect(page.getByLabel('Email address')).toBeVisible();
	// Signed out, the same card offers Sign in.
	await page.goto('/profile');
	await page
		.getByTestId('profile-account')
		.getByRole('button', { name: 'Sign in or sign up' })
		.tap();
	await expect(
		page
			.getByRole('dialog', { name: 'Sign in or sign up', exact: true })
			.getByLabel('Email address')
	).toBeVisible();
});

test('my data downloads with the account name and the time in its file name', async ({ page }) => {
	await signInWithCode(page, uniqueEmail('export'));
	const name = await page.getByTestId('account-username').textContent();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download my data' }).tap();
	expect((await download).suggestedFilename()).toMatch(
		new RegExp(`^${BRAND.fileSlug}-${name}-\\d{4}-\\d{2}-\\d{2}-\\d{4}\\.json$`)
	);
});

test('my data downloads whole when it is more than is read at once', async ({ page }) => {
	await signInWithCode(page, uniqueEmail('export-large'));
	const ids = await page.evaluate(async () => {
		// Over 4 MB together (MAX_SYNC_BYTES), so the server reads them in more than one part.
		const body = 'x'.repeat(900_000);
		for (let i = 0; i < 6; i++) {
			const saved = await fetch('/api/account/sync', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					since: 0,
					kinds: [],
					changes: [{ kind: 'notes', id: `large-${i}`, baseRev: 0, body }]
				})
			});
			if (!saved.ok) throw new Error(`Saving answered ${saved.status}`);
		}
		const { docs } = await (await fetch('/api/account/export')).json();
		return docs
			.filter((doc: { kind: string; body: unknown }) => doc.kind === 'notes' && doc.body === body)
			.map((doc: { id: string }) => doc.id);
	});
	expect(ids).toEqual([0, 1, 2, 3, 4, 5].map((i) => `large-${i}`));
});

/** The session cookie the browser holds, if any. */
async function sessionCookie(page: Page) {
	return (await page.context().cookies()).find((cookie) => cookie.name === SESSION_COOKIE);
}

test('a password set in Account settings signs in from Welcome back', async ({ page }) => {
	// Capitals in the address are kept as typed; the account is still found ignoring case.
	const email = uniqueEmail('Create');
	const password = 'correct horse battery';
	await signInWithCode(page, email);
	await expect(page.getByTestId('account-password')).toHaveText('None');
	await page.getByRole('button', { name: 'Set password' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Set password' });
	await dialog.getByLabel('New password').fill(password);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('account-password')).toHaveText('Set');
	// Keep me signed in is on by default: the cookie outlives the browser.
	expect((await sessionCookie(page))?.expires).toBeGreaterThan(Date.now() / 1000 + 86400);

	await signOut(page);
	await page.getByLabel('Email address').fill(email.toLowerCase());
	await page.getByRole('button', { name: 'Next' }).tap();
	await page.getByRole('button', { name: 'Use my password' }).tap();
	await expect(page.getByRole('heading', { name: 'Enter your password' })).toBeVisible();
	await page.getByLabel('Password', { exact: true }).fill('not the password');
	const response = page.waitForResponse((r) => r.url().endsWith('/api/auth/password'));
	await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
	const wrong = [(await response).status(), (await (await response).json()).error];
	expect(wrong[0]).toBe(401);
	await expect(page.getByRole('status').filter({ hasText: 'do not match' })).toBeVisible();
	// Signing in with a password still never says whether an address has an account.
	const unknown = await page.evaluate(async (address) => {
		const answer = await fetch('/api/auth/password', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email: address, password: 'not the password' })
		});
		return [answer.status, (await answer.json()).error];
	}, uniqueEmail('nobody'));
	expect(unknown).toEqual(wrong);

	// Without Keep me signed in, the cookie ends with the browser.
	await page.getByLabel('Password', { exact: true }).fill(password);
	const remember = page.getByRole('checkbox', { name: 'Keep me signed in' });
	await expect(remember).toBeChecked();
	await page.getByText('Keep me signed in', { exact: true }).tap();
	await expect(remember).not.toBeChecked();
	await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
	await expect(page.getByTestId('account-email')).toHaveText(email);
	expect((await sessionCookie(page))?.expires).toBe(-1);
	await page.reload();
	await expect(page.getByTestId('account-email')).toHaveText(email);
	expect((await sessionCookie(page))?.expires).toBe(-1);
});

test('a forgotten password signs in with a code instead', async ({ page }) => {
	const email = uniqueEmail('forgot');
	await signInWithCode(page, email);
	await page.getByRole('button', { name: 'Set password' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Set password' });
	await dialog.getByLabel('New password').fill('a much longer password');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('account-password')).toHaveText('Set');

	await signOut(page);
	await page.getByLabel('Email address').fill(email);
	await page.getByRole('button', { name: 'Next' }).tap();
	await page.getByRole('button', { name: 'Use my password' }).tap();
	await page.getByRole('button', { name: 'Forgot it? Email me a code' }).tap();
	await page.getByLabel(`Code sent to ${email}`).fill(await previewCode(page));
	await expect(page.getByTestId('account-email')).toHaveText(email);
});

// Account has no icon row of its own (Trevor, 2026-10-30), and Profile in the menu keeps its
// own icon even when the Profile has a character token (Trevor, 2026-10-30).
test('Profile in the menu keeps its icon with a character token chosen', async ({ page }) => {
	await signInWithCode(page, uniqueEmail('icon'));
	await expect(page.getByRole('button', { name: 'Change icon' })).toHaveCount(0);
	const settings = await openSettingsDialog(page);
	await settings.getByRole('button', { name: 'Profile', exact: true }).tap();
	const profile = page.getByRole('dialog', { name: 'Profile', exact: true });
	// The character token is a detail (Trevor, 2026-11-16).
	await profile.getByTestId('profile-detail-new').tap();
	const form = page.getByRole('dialog', { name: 'New detail' });
	await form.getByRole('combobox', { name: 'Detail' }).tap();
	await page.getByRole('option', { name: 'Character token', exact: true }).tap();
	await form.getByRole('button', { name: 'Pick character' }).tap();
	const picker = page.getByRole('dialog', { name: 'Character token' });
	await picker.getByRole('searchbox').fill('Fortune Teller');
	await picker
		.getByRole('button', { name: /Fortune Teller/ })
		.first()
		.tap();
	await expect(picker).toBeHidden();
	await form.getByRole('button', { name: 'Save' }).tap();
	await profile.getByRole('button', { name: 'Close' }).first().tap();
	await expect(profile).toBeHidden();

	const link = (await openMenu(page)).getByRole('link', { name: 'Profile', exact: true });
	await expect(link.getByTestId('profile-icon')).toHaveCount(0);
	await expect(link.locator('img')).toHaveCount(0);
});

// Trevor (2026-10-18): what Download my data saves, Import data reads back in.
test(
	'a downloaded data file imports into another account, adding only what is missing',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		await signInWithCode(page, uniqueEmail('export'));
		await addScript(page, 'Storm Front');
		await expect.poll(() => profileScriptNames(page)).toContain('Storm Front');
		// Its settings get there shortly after sign-in too: the file must hold both.
		await expect.poll(() => profileDocCount(page, 'settings')).toBe(1);
		await page.goto('/account');
		const downloading = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Download my data' }).tap();
		const file = testInfo.outputPath('my-data.json');
		await (await downloading).saveAs(file);

		// Another account on another device, which has never seen the script.
		const other = await browser.newContext({ ...testInfo.project.use });
		const second = await other.newPage();
		const part = () => Math.floor(Math.random() * 254) + 1;
		await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });
		await signInWithCode(second, uniqueEmail('import'));
		// The new account gets the device's settings shortly after sign-in; an import planned
		// before then counts them as new too (CI flake, 2026-10-26 and 27).
		await expect.poll(() => profileDocCount(second, 'settings')).toBe(1);
		await expect.poll(() => profileDocCount(second, 'profile')).toBe(1);
		const importOnce = async () => {
			await second.locator('input[type="file"][aria-label="Import data"]').setInputFiles(file);
			return second.getByRole('alertdialog', { name: 'Import data' });
		};
		let dialog = await importOnce();
		const plan = dialog.getByTestId('import-plan');
		await expect(plan.getByRole('row', { name: 'Items to add' })).toContainText('1');
		// Each account starts with its first device's settings (Trevor, 2026-11-09) and choices, here
		// the answer about the Storyteller's sounds every test starts with, so both are already there.
		await expect(plan.getByRole('row', { name: 'Already in your account' })).toContainText('2');
		await dialog.getByRole('button', { name: 'Confirm' }).tap();
		await expect.poll(() => profileScriptNames(second)).toEqual(['Storm Front']);

		// The same file again has nothing to add.
		dialog = await importOnce();
		await expect(plan.getByRole('row', { name: 'Already in your account' })).toContainText('3');
		await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
		await other.close();
	}
);

// Trevor, 2026-12-22: a big change to the account asks for a fresh code or the password first. The
// server asks 10 minutes after signing in (worker/account/sign-in.test.ts moves its clock on for
// that); here it is made to, once for each change.
test('a big change asks to confirm it is you, by code and by password', async ({ page }) => {
	await signInWithCode(page, uniqueEmail('confirms'));
	const askFirst = (path: string) =>
		page.route(
			path,
			(route) =>
				route.fulfill({ status: 403, json: { error: 'Confirm it is you.', confirm: true } }),
			{ times: 1 }
		);
	const asks = page.getByRole('dialog', { name: 'Confirm it’s you' });
	const setPassword = page.getByRole('dialog', { name: 'Set password' });
	const password = 'correct horse battery';

	// No password yet: the code goes out at once, and its last digit confirms.
	await askFirst('**/api/account/password');
	await page.getByRole('button', { name: 'Set password' }).tap();
	await setPassword.getByLabel('New password').fill(password);
	await setPassword.getByRole('button', { name: 'Confirm' }).tap();
	await expect(asks).toBeVisible();
	const note = asks.getByTestId('identity-note');
	await expect(note).toContainText(/\d{6}/);
	const code = /\d{6}/.exec((await note.textContent())!)![0];
	await asks.getByLabel(/^Code sent to/).fill(code);
	await expect(asks).toBeHidden();
	await expect(setPassword).toBeHidden();
	await expect(page.getByTestId('account-password')).toHaveText('Set');

	// Cancelled, nothing changes.
	await askFirst('**/api/account/password');
	await page.getByRole('button', { name: 'Set password' }).tap();
	await setPassword.getByLabel('New password').fill('another good password');
	await setPassword.getByRole('button', { name: 'Confirm' }).tap();
	await asks.getByRole('button', { name: 'Cancel' }).tap();
	await expect(setPassword.getByText('Nothing was changed.')).toBeVisible();
	await setPassword.getByRole('button', { name: 'Cancel' }).tap();

	// With a password, that is asked for, and deleting waits for it.
	await askFirst('**/api/account/confirm');
	await page.getByRole('button', { name: 'Delete account' }).tap();
	const deleting = page.getByRole('alertdialog', { name: 'Delete your account?' });
	const id = (await page.getByTestId('account-id').textContent()) ?? '';
	await deleting.getByLabel(`Type ${id} to confirm`).fill(id);
	await deleting.getByRole('button', { name: 'Confirm' }).tap();
	const typed = asks.getByLabel('Password', { exact: true });
	await typed.fill('not the password');
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await expect(note).toHaveText('That is not your password.');
	await typed.fill(password);
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('sign-in')).toBeVisible();
});
