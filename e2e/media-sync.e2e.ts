import { expect, test, type Page } from '@playwright/test';
import { signIn } from './admin.ts';
import { signInWithCode } from './sign-in.ts';

// Pictures and sounds follow the signed-in account (Trevor, 2026-12-22: "Everything incl. images
// now"). How one is described as a document is in features/library/media-item.test.ts.

const part = () => Math.floor(Math.random() * 254) + 1;
const ip = () => `10.${part()}.${part()}.${part()}`;
const lookNow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

/** Longer than what fits in a document, so each is a file of its own. */
const PICTURE = `data:image/png;base64,${'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'.repeat(300)}`;

/** The text of each art pack this device holds. */
const packs = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<string[]>((resolve, reject) => {
				const open = indexedDB.open('grim-games-art', 1);
				open.onupgradeneeded = () => open.result.createObjectStore('packs');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const all = open.result.transaction('packs').objectStore('packs').getAll();
					all.onsuccess = () => {
						open.result.close();
						resolve(all.result as string[]);
					};
				};
			})
	);

const avatar = (page: Page) =>
	page.evaluate(() => localStorage.getItem('grim-games:player-picture:v1'));

test('an art pack and your picture reach another device, and a delete there comes back', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip() });
	const email = `media-${Date.now()}-${part()}@example.com`;
	await page.goto('/privacy');
	const pack = {
		kind: 'art-pack',
		format: 1,
		id: 'inked',
		name: 'Inked',
		pictures: { imp: PICTURE }
	};
	await page.evaluate(
		({ text, picture }) =>
			new Promise<void>((resolve, reject) => {
				localStorage.setItem('grim-games:player-picture:v1', picture);
				const open = indexedDB.open('grim-games-art', 1);
				open.onupgradeneeded = () => open.result.createObjectStore('packs');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const tx = open.result.transaction('packs', 'readwrite');
					tx.objectStore('packs').put(text, 'inked');
					tx.oncomplete = () => {
						open.result.close();
						resolve();
					};
				};
			}),
		{ text: JSON.stringify(pack), picture: PICTURE }
	);

	await page.goto('/account');
	await signInWithCode(page, email);
	const sheet = page.getByRole('alertdialog', { name: "Add this device's data to your account?" });
	await expect(
		sheet.getByRole('checkbox', {
			name: '2 pictures, art packs and sound packs',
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
		expect((await avatar(other)) === PICTURE).toBe(true);
		expect((await packs(other)).join().includes(PICTURE)).toBe(true);
	}).toPass({ timeout: 40_000 });

	// Download my data holds the files too, and nobody else can reach one.
	const answers = await other.evaluate(async () => {
		const exported = await (await fetch('/api/account/export')).json();
		const hashes = Object.keys(exported.files);
		const status = async (path: string, init?: RequestInit) => (await fetch(path, init)).status;
		const put = { method: 'PUT', body: new Uint8Array([1]) };
		const type = { 'Content-Type': 'application/octet-stream' };
		const file = `/api/account/files/${hashes[0]}`;
		return {
			files: hashes.length,
			mine: await status(file),
			signedOut: await status(file, { credentials: 'omit' }),
			wrongHash: await status(file, { ...put, headers: type }),
			wrongType: await status(file, put),
			notAFile: await status('/api/account/files/..%2Fother')
		};
	});
	expect(answers).toEqual({
		files: 2,
		mine: 200,
		signedOut: 401,
		wrongHash: 400,
		wrongType: 403,
		notAFile: 400
	});

	await other.goto('/library');
	const row = other.getByTestId('library-table').getByRole('button', { name: /^Inked/ });
	await row.tap();
	await row.tap();
	await other.getByRole('button', { name: 'Delete Inked' }).tap();
	await other
		.getByRole('alertdialog', { name: 'Delete Inked?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(async () => {
		await lookNow(page);
		expect(await packs(page)).toHaveLength(0);
	}).toPass({ timeout: 40_000 });
	expect((await avatar(page)) === PICTURE).toBe(true);
	await context.close();
});
