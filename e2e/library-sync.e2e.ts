import { libraryAdd, libraryItem, newFolder, openImport, rowAction } from './library-actions.ts';
import { expect, test, type Page } from '@playwright/test';
import { saveTheme } from './theme.ts';
import { openModesAndRules } from './new-game.ts';
import { GAME_VERSION } from './shell.ts';
import { signInWithCode } from './sign-in.ts';

// The Library's folders, tags, names and character collections follow a signed-in account
// (account sync, Library and Accounts threads, 2026-10-18). Local runs use the preview email
// sender, which shows the sign-in code on screen.

const ip = () => {
	const part = () => Math.floor(Math.random() * 254) + 1;
	return `10.${part()}.${part()}.${part()}`;
};

test.beforeEach(async ({ page }) => {
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
});

async function signIn(page: Page, email: string, creating: boolean) {
	await page.goto('/account');
	expect(await signInWithCode(page, email)).toBe(creating ? 'created' : 'signed-in');
	await expect(page.getByTestId('account-email')).toHaveText(email);
}

/** The first sign-in sheet (Accounts' sync plan step 2): Confirm adds, Cancel keeps it here. */
async function answerSheet(page: Page, offered: string, add: boolean) {
	const sheet = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await expect(sheet.getByRole('checkbox', { name: offered, includeHidden: true })).toBeChecked();
	await sheet.getByRole('button', { name: add ? 'Confirm' : 'Cancel' }).tap();
	await expect(sheet).toBeHidden();
}

const row = (page: Page, name: string) =>
	page.getByTestId('library-table').getByRole('button', { name: new RegExp(`^${name}`) });

/** Opens the Library again until another device's change has arrived. */
async function eventually(page: Page, check: () => Promise<void>) {
	await expect(async () => {
		await page.goto('/library');
		await check();
	}).toPass({ timeout: 20_000 });
}

test('Library folders and collections follow the account to another device', async ({
	page,
	browser
}, testInfo) => {
	// Two devices, each signing in and waiting for the other.
	test.setTimeout(120_000);
	const email = `library-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
	const other = await browser.newContext({ ...testInfo.project.use });
	const second = await other.newPage();
	await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });

	// Made before signing in: it joins the account at the first sign-in.
	await page.goto('/library');
	await newFolder(page, 'Club night');
	await signIn(page, email, true);
	await answerSheet(page, '1 Library folder, tag or name', true);
	await page.goto('/library');
	await expect(row(page, 'Club night')).toBeVisible();

	// The other device had its own folder; signing in keeps both.
	await second.goto('/library');
	await newFolder(second, 'Teensy');
	await signIn(second, email, false);
	await answerSheet(second, '1 Library folder, tag or name', true);
	await eventually(second, async () => {
		await expect(row(second, 'Club night')).toBeVisible({ timeout: 2000 });
		await expect(row(second, 'Teensy')).toBeVisible();
	});
	await eventually(page, () => expect(row(page, 'Teensy')).toBeVisible({ timeout: 2000 }));

	// A collection made on one device shows on the other.
	await (await libraryAdd(page, 'New collection')).tap();
	const naming = page.getByRole('dialog', { name: 'New collection' });
	await naming.getByRole('textbox', { name: 'Name' }).fill('Night picks');
	await naming.getByRole('textbox', { name: 'Name' }).press('Enter');
	await eventually(second, () => expect(row(second, 'Night picks')).toBeVisible({ timeout: 2000 }));

	// And a folder deleted on one is gone from the other.
	await (await rowAction(second, 'Teensy', 'Delete')).tap();
	await second.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await eventually(page, () => expect(row(page, 'Teensy')).toHaveCount(0, { timeout: 2000 }));
	await expect(row(page, 'Club night')).toBeVisible();
	await other.close();
});

const stormFront = [
	{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
	'barkeep',
	'cardcounter',
	'folkhero',
	'apothecary',
	'outlaw'
];

async function addScript(page: Page, name = 'Storm Front') {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	const json = [{ ...(stormFront[0] as object), name }, ...stormFront.slice(1)];
	await paste.getByLabel('Link or JSON').fill(JSON.stringify(json));
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, name)).toBeVisible();
}

// Library and profile scripts are one list (sync plan, Trevor 2026-10-18).
test('a script removed from the Library on one device leaves the other too', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const email = `scripts-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
	const other = await browser.newContext({ ...testInfo.project.use });
	const second = await other.newPage();
	await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });

	// Both devices added the same script, so each has it in its own Recent list.
	await signIn(page, email, true);
	await addScript(page);
	await signIn(second, email, false);
	await addScript(second);
	// Only on the second device, so its Library can be seen to have loaded.
	await addScript(second, 'Second Wind');
	await second.goto('/library');
	await expect(row(second, 'Storm Front')).toBeVisible();

	await page.goto('/library');
	await (await rowAction(page, 'Storm Front', 'Delete')).tap();
	await page
		.getByRole('alertdialog', { name: 'Remove script?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(row(page, 'Storm Front')).toHaveCount(0);

	await eventually(second, async () => {
		await expect(row(second, 'Second Wind')).toBeVisible();
		await expect(row(second, 'Storm Front')).toHaveCount(0, { timeout: 2000 });
	});
	await other.close();
});

// Whatever Import takes reaches the account too (Trevor, 2026-12-31: "Sync needs to match limit
// for mb").
test('a script as large as Import takes reaches the other device whole', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const email = `large-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
	const other = await browser.newContext({ ...testInfo.project.use });
	const second = await other.newPage();
	await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });

	const image = `data:image/png;base64,${'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'.repeat(400)}`;
	const characters = Array.from({ length: 150 }, (_, at) => ({
		id: `painted${at}`,
		name: `Painted ${at}`,
		team: at === 0 ? 'demon' : 'townsfolk',
		ability: 'Each night, learn something.',
		image
	}));
	await signIn(page, email, true);
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'gallery.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify([{ id: '_meta', name: 'Gallery' }, ...characters]))
	});
	await expect(libraryItem(page, 'Gallery')).toBeVisible();

	await signIn(second, email, false);
	await eventually(second, () => expect(row(second, 'Gallery')).toBeVisible({ timeout: 2000 }));
	const kept = await (await second.request.get('/api/account/docs/script')).json();
	const pictures = kept.docs[0].body.json.filter((entry: { image?: unknown }) =>
		JSON.stringify(entry.image ?? '').includes(image)
	);
	expect(pictures).toHaveLength(characters.length);
	await other.close();
});

/** Adds a game mode file on New game (Modes and rules, Import), as someone pasting one they wrote. */
async function addMode(page: Page, id: string, name: string) {
	await page.goto('/new-game');
	const picks = await openModesAndRules(page);
	await picks.getByRole('button', { name: 'Import', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog.getByTestId('import-text').fill(
		JSON.stringify({
			format: 2,
			id,
			name,
			games: [{ id: 'wildheart-last-orders', version: GAME_VERSION }],
			sources: [],
			setup: { assignment: { kind: 'bag' } }
		})
	);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toHaveCount(0);
}

/** Opens New game again until Modes and rules offers `name`. */
async function modeOffered(page: Page, name: string) {
	await expect(async () => {
		await page.goto('/new-game');
		const picks = await openModesAndRules(page);
		await expect(
			picks.getByTestId('game-modes').getByText(`${name} (Beta)`, { exact: true })
		).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: 20_000 });
	await page.keyboard.press('Escape');
}

// Games, game modes and special rules follow the account too (Trevor, 2026-12-18: "account sync
// should sync everything").
test('a game mode added on one device is offered on the other', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const email = `modes-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
	const other = await browser.newContext({ ...testInfo.project.use });
	const second = await other.newPage();
	await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });

	// Added before signing in: the first sign-in sheet offers it.
	await addMode(page, 'cloud-buffet', 'Cloud Buffet');
	await signIn(page, email, true);
	await answerSheet(page, '1 game, game mode or special rule', true);

	await signIn(second, email, false);
	await modeOffered(second, 'Cloud Buffet');

	// Added after signing in: it goes to the account at once.
	await addMode(second, 'rain-buffet', 'Rain Buffet');
	await modeOffered(page, 'Rain Buffet');
	await other.close();
});

// A saved theme takes the person's own colours out of their settings, so it has to follow the
// account as they did, or their other devices would show the app's own theme (2026-12-22).
test('a theme saved on one device is the look of the other', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const email = `themes-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
	const other = await browser.newContext({ ...testInfo.project.use });
	const second = await other.newPage();
	await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	const accent = (on: Page) =>
		on.evaluate(() => document.documentElement.style.getPropertyValue('--accent').trim());

	await signIn(page, email, true);
	await signIn(second, email, false);
	await saveTheme(page, 'Harbour', { group: 'Accents and buttons', name: 'Accent', to: '#7fd1c4' });
	await expect.poll(() => accent(page)).toBe('#7fd1c4');
	await expect(async () => {
		await second.goto('/');
		await expect.poll(() => accent(second), { timeout: 4000 }).toBe('#7fd1c4');
	}).toPass({ timeout: 30_000 });
	await expect(second.locator('html')).toHaveAttribute('data-theme', /^library:theme-/);
	await other.close();
});
