import { expect, test, type Locator, type Page } from '@playwright/test';
import { NEW_PASSWORD, newUsername, previewCode, signInWithCode } from './sign-in.ts';
import { libraryItem, openImport } from './library-actions.ts';
import { theMenu } from './shell.ts';
import { chooseScript } from './new-game.ts';

// Trevor, 2026-12-23: "Can we allow for multiple accounts to be added at the same time, so users
// can swap between them?" He picked the switcher at the foot of the menu.

test.beforeEach(async ({ page }) => {
	const address = `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': address });
});
const email = (name: string) => `${name}-${crypto.randomUUID().slice(0, 12)}@example.com`;

/** Opens the accounts from the foot of the menu, which says `name` is in use. */
async function openAccounts(page: Page, name: string) {
	const foot = (await theMenu(page)).getByTestId('nav-account');
	await expect(foot).toContainText(name);
	await foot.tap();
	const accounts = page.getByRole('dialog', { name: 'Accounts', exact: true });
	await expect(accounts).toBeVisible();
	return accounts;
}

/** Signs in to a new account beside the one in use. */
async function addAccount(page: Page, inUse: string, address: string, username: string) {
	await (
		await openAccounts(page, inUse)
	)
		.getByRole('button', { name: 'Add another account' })
		.tap();
	const form = page.getByTestId('sign-in');
	await expect(form).toContainText(`You'll stay signed in to ${inUse} too.`);
	await form.getByLabel('Email address').fill(address);
	await form.getByRole('button', { name: 'Next' }).tap();
	await form.getByLabel('Username', { exact: true }).fill(username);
	await form.getByLabel('Password', { exact: true }).fill(NEW_PASSWORD);
	await form
		.getByText('I’m 13 or over and accept the Terms and Privacy policy', { exact: true })
		.tap();
	await form.getByRole('button', { name: 'Create account' }).tap();
	// The page starts again with the new account's own things.
	const reloaded = page.waitForEvent('load');
	await form.getByLabel(`Code sent to ${address}`).fill(await previewCode(page));
	await reloaded;
}

async function addScript(page: Page, name: string) {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	const script = [
		{ id: '_meta', name },
		'barkeep',
		'cardcounter',
		'folkhero',
		'apothecary',
		'outlaw'
	];
	await paste.getByLabel('Link or JSON').fill(JSON.stringify(script));
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, name)).toBeVisible();
}

/** The first account, with a script of its own. */
async function firstAccount(page: Page): Promise<string> {
	const ann = newUsername();
	await page.goto('/account');
	await signInWithCode(page, email('ann'), page, ann);
	await expect(page.getByTestId('account-email')).toBeVisible();
	return ann;
}

test('a second account is added from the menu, and each keeps its own things', async ({ page }) => {
	test.slow();
	const ann = await firstAccount(page);
	await addScript(page, 'Storm Front');
	const [bob, bobEmail] = [newUsername(), email('bob')];
	await page.goto('/');
	await addAccount(page, ann, bobEmail, bob);

	// Nothing of Ann's shows, nor is offered to Bob's account.
	await page.goto('/library');
	await expect(page.getByText('No items')).toBeVisible();
	await expect(page.getByText('Storm Front')).toHaveCount(0);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	await addScript(page, 'Second Wind');
	await page.goto('/');

	const accounts = await openAccounts(page, bob);
	await expect(accounts.getByRole('listitem')).toHaveCount(2);
	await expect(accounts.locator('[aria-current="true"]')).toContainText(bobEmail);
	const back = page.waitForEvent('load');
	await accounts.getByRole('button', { name: ann }).first().tap();
	await back;
	await page.goto('/library');
	await expect(page.getByText('Storm Front').first()).toBeVisible();
	await expect(page.getByText('Second Wind')).toHaveCount(0);
});

test('signing out of one moves to the other, and of all signs the device out', async ({ page }) => {
	test.slow();
	const ann = await firstAccount(page);
	const bob = newUsername();
	await addAccount(page, ann, email('bob'), bob);

	let accounts = await openAccounts(page, bob);
	const moved = page.waitForEvent('load');
	await accounts.getByRole('button', { name: `Sign out of ${bob}` }).tap();
	const asks = page.getByRole('alertdialog', { name: `Sign out of ${bob}?` });
	await expect(asks).toContainText(`You'll switch to ${ann}`);
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await moved;

	accounts = await openAccounts(page, ann);
	await expect(accounts.getByRole('listitem')).toHaveCount(1);
	await expect(accounts.getByRole('button', { name: 'Sign out of all' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await page.reload();
	await addAccount(page, ann, email('cat'), newUsername());
	const foot = (await theMenu(page)).getByTestId('nav-account');
	await foot.tap();
	const out = page.waitForEvent('load');
	await page.getByRole('button', { name: 'Sign out of all' }).tap();
	await out;
	await expect((await theMenu(page)).getByTestId('nav-account')).toContainText('Sign In');
});

/** Each account's own picture, chosen on its Profile. */
async function ownPicture(page: Page) {
	await page.goto('/profile');
	const picture = page.getByTestId('avatar-picture');
	await picture.getByRole('button', { name: 'Edit profile picture' }).tap();
	await page.getByRole('menuitem', { name: 'Choose a ready-made picture' }).tap();
	const sheet = page.getByRole('dialog', { name: 'Ready-made pictures' });
	await sheet.getByRole('button', { name: 'Fish' }).tap();
	await expect(sheet).toBeHidden();
	// Kept in the account before the device moves to another one.
	await expect(async () => {
		const media = await page.evaluate(async () => (await fetch('/api/account/docs/media')).text());
		expect(media).toContain('picture:player');
	}).toPass({ timeout: 20_000 });
}

/** The picture drawn and loaded in `place`, not the initials. */
async function expectPicture(place: Locator) {
	const face = place.getByTestId('avatar-face');
	await expect(face).toHaveAttribute('data-picture', 'true');
	await expect
		.poll(() => face.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
}

// Trevor, 2026-12-25: "Profile icon set in account page dies not reflect in account changer".
test('each account shows its own picture at the foot of the menu and in the accounts', async ({
	page
}) => {
	test.slow();
	const ann = await firstAccount(page);
	await ownPicture(page);
	await page.goto('/');
	await expectPicture((await theMenu(page)).getByTestId('nav-account'));
	// Close the phone's drawer again.
	await page.goto('/');
	const bob = newUsername();
	await addAccount(page, ann, email('bob'), bob);

	// Ann waits now: her picture comes from her account. Bob has none of his own yet.
	await page.goto('/');
	const accounts = await openAccounts(page, bob);
	await expectPicture(accounts.getByRole('listitem').filter({ hasText: ann }));
});

test('switching from a game asks first, then leaves it', async ({ page }) => {
	test.slow();
	const ann = await firstAccount(page);
	const bob = newUsername();
	await addAccount(page, ann, email('bob'), bob);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await page.goto(board);

	let accounts = await openAccounts(page, bob);
	await accounts.getByRole('button', { name: ann }).first().tap();
	const asks = page.getByRole('alertdialog', { name: `Switch to ${ann}?` });
	await expect(asks).toContainText(`${bob} will leave this game and its call.`);
	await asks.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page).toHaveURL(new RegExp(`${board}$`));

	accounts = page.getByRole('dialog', { name: 'Accounts', exact: true });
	const away = page.waitForEvent('load');
	await accounts.getByRole('button', { name: ann }).first().tap();
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await away;
	await expect(page).toHaveURL(/\/$/);
	await expect((await theMenu(page)).getByTestId('nav-account')).toContainText(ann);
});
