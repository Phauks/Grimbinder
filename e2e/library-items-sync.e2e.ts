import { expect, test, type Page } from '@playwright/test';
import { signIn } from './admin.ts';
import { addNote, expectNotes, noteRows } from './notes.ts';
import { signInWithCode } from './sign-in.ts';
import { openNotes } from './tabs.ts';

// The rest of the Library, the Profile and player notes follow the signed-in account (Trevor,
// 2026-12-18: "account sync should sync everything"). Which change wins is in
// src/lib/features/account/sync/list-book.test.ts and player/notebook.test.ts.

const part = () => Math.floor(Math.random() * 254) + 1;
const ip = () => `10.${part()}.${part()}.${part()}`;
const lookNow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

/** What a device keeps under a key; the stores' own screens have their own tests. */
const kept = (page: Page, key: string) =>
	page.evaluate((k) => localStorage.getItem(k) ?? '', `grim-games:${key}`);

const character = (savedId: string, name: string) => ({
	savedId,
	entry: { id: name.toLowerCase(), name, team: 'townsfolk', ability: 'Each night, wait.' },
	updatedAt: 1
});

test('characters, the Profile and notes reach another device, and offline changes are kept', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	const email = `library-items-${Date.now()}-${part()}@example.com`;
	await page.addInitScript(
		(made) => {
			if (localStorage.getItem('grim-games:characters')) return;
			localStorage.setItem('grim-games:characters', JSON.stringify(made));
			localStorage.setItem(
				'grim-games:player-settings:v1',
				JSON.stringify({ flavour: 'Loud one' })
			);
		},
		{ version: 1, characters: [character('c-1', 'Baker')] }
	);
	await page.goto('/account');
	await signInWithCode(page, email);
	const sheet = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await expect(
		sheet.getByRole('checkbox', {
			name: '1 character, info token or other Library item',
			includeHidden: true
		})
	).toBeChecked();
	await sheet.getByRole('button', { name: 'Confirm' }).tap();
	await expect(sheet).toBeHidden();

	const context = await browser.newContext({ ...testInfo.project.use });
	const other = await context.newPage();
	await other.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	await signIn(other, email);
	await expect(async () => {
		await lookNow(other);
		expect(await kept(other, 'characters')).toContain('Baker');
		expect(await kept(other, 'player-settings:v1')).toContain('Loud one');
	}).toPass({ timeout: 40_000 });

	// Made there while it couldn't tell the account: it joins the account's rather than going.
	await other.goto('/privacy');
	await other.evaluate(
		(added) => {
			const stored = JSON.parse(localStorage.getItem('grim-games:characters') ?? '{}');
			stored.characters.push(added);
			localStorage.setItem('grim-games:characters', JSON.stringify(stored));
		},
		character('c-2', 'Miller')
	);
	await other.reload();
	await expect(async () => {
		await lookNow(page);
		expect(await kept(page, 'characters')).toContain('Miller');
	}).toPass({ timeout: 40_000 });
	expect(await kept(other, 'characters')).toContain('Baker');
	expect(await kept(other, 'characters')).toContain('Miller');

	// A note written on one shows in the other's open notebook for the same script.
	for (const device of [page, other]) {
		await device.goto('/play');
		await device.getByRole('button', { name: 'First Round' }).tap();
		await openNotes(device);
	}
	await addNote(page, page, { title: 'Read', text: 'Ana is the Peeping Tom' });
	await expect(async () => {
		await lookNow(other);
		await expect(noteRows(other)).toHaveCount(1, { timeout: 2000 });
	}).toPass({ timeout: 40_000 });
	await expectNotes(other, ['Read: Ana is the Peeping Tom']);
	await context.close();
});

/** The account's own copy of its Library items, by name. */
const inAccount = (page: Page) =>
	page.evaluate(async () => {
		const response = await fetch('/api/account/sync', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ since: 0, changes: [], kinds: ['library-item'] })
		});
		return response.text();
	});

/** Saves a character on this device; the next page load reads it. */
const make = (page: Page, savedId: string, name: string) =>
	page.evaluate(
		(value) => localStorage.setItem('grim-games:characters', value),
		JSON.stringify({ version: 1, characters: [character(savedId, name)] })
	);

test('the first sign-in asks about the data here on whichever screen comes next', async ({
	page
}) => {
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	await page.goto('/privacy');
	await make(page, 'c-1', 'Baker');
	await page.goto('/account');
	await signInWithCode(page, `asks-${Date.now()}-${part()}@example.com`);
	await expect(page.getByTestId('account-email')).toBeVisible();

	// Off to the Library with the question unanswered: it is asked again there.
	await page.goto('/library');
	const sheet = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await sheet.getByRole('button', { name: 'Confirm' }).tap();
	await expect(sheet).toBeHidden();
	await expect.poll(() => inAccount(page), { timeout: 20_000 }).toContain('Baker');
});

test('what is made after signing in on an empty device joins the account unasked', async ({
	page
}) => {
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	// The account's own data hasn't come yet when the character is made.
	await page.route('**/api/account/sync', (route) => route.abort());
	await page.goto('/account');
	await signInWithCode(page, `unasked-${Date.now()}-${part()}@example.com`);
	await make(page, 'c-2', 'Miller');
	await page.unroute('**/api/account/sync');
	await page.goto('/library');
	await expect.poll(() => inAccount(page), { timeout: 40_000 }).toContain('Miller');
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
