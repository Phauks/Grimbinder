import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { itemAction, libraryItem, libraryTable } from './library-actions.ts';
import { listedAdmin, signIn } from './admin.ts';
import { newUsername, signInQuietly } from './sign-in.ts';
import { pageAction } from './page-actions.ts';

// A game saved as a table for Tabletop Simulator (Trevor, 2026-12-25): its pictures go online,
// as Tabletop Simulator loads them from links, and go again when their owner says so.

interface Piece {
	Nickname: string;
	CustomDeck?: Record<string, { FaceURL: string; BackURL: string }>;
	CustomImage?: { ImageURL: string };
}
interface Table {
	SaveName: string;
	ObjectStates: { Name: string; ContainedObjects: Piece[] }[];
}

/** Werewolf's export window, for someone signed in. */
async function openExport(page: Page, project: string): Promise<Locator> {
	await addGameFiles(page, 'werewolf');
	await page.goto('/library');
	await signInQuietly(page, `table-${project}-${Date.now()}@example.com`);
	await page.reload();
	// Signed in for the first time here: the game on this device goes to the account.
	await page
		.getByRole('alertdialog', { name: 'Add this device' })
		.or(page.getByRole('dialog', { name: 'Add this device' }))
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await libraryTable(page)
		.getByRole('button', { name: /^Werewolf/ })
		.tap();
	await (await itemAction(libraryItem(page, 'Werewolf'), 'Print or export')).tap();
	const dialog = page.getByRole('dialog', { name: 'Print or export Werewolf' });
	// Downloaded from the Workshop, so only its maker can print it.
	await expect(dialog.getByRole('radio', { name: 'Tabletop Simulator' })).toBeChecked();
	return dialog;
}

/** The table's file, once its pictures are online. */
async function downloaded(page: Page, dialog: Locator): Promise<Table> {
	const saving = page.waitForEvent('download');
	await dialog.getByRole('button', { name: 'Download', exact: true }).tap();
	await expect(dialog.getByTestId('table-export-status')).toContainText('Making pictures');
	const download = await saving;
	expect(download.suggestedFilename()).toBe('werewolf.json');
	return JSON.parse(await readFile(await download.path(), 'utf8')) as Table;
}

const inside = (table: Table, name: string) =>
	table.ObjectStates.find((object) => object.Name === name)!.ContainedObjects;

test('a game downloads for Tabletop Simulator, with its cards online until they are deleted', async ({
	page,
	playwright
}, info) => {
	const dialog = await openExport(page, info.project.name);
	const table = await downloaded(page, dialog);
	expect(table.SaveName).toBe('Werewolf');
	const seer = inside(table, 'Deck').find((card) => card.Nickname === 'Seer')!;
	const { FaceURL, BackURL } = Object.values(seer.CustomDeck!)[0];
	const token = inside(table, 'Bag')[0].CustomImage!.ImageURL;

	// Tabletop Simulator has no account here.
	const stranger = await playwright.request.newContext();
	for (const [name, url] of Object.entries({ face: FaceURL, back: BackURL, token })) {
		const picture = await stranger.get(url);
		const contentType = name === 'token' ? 'image/png' : 'image/jpeg';
		expect(picture.headers()['content-type']).toBe(contentType);
		await info.attach(name, { body: await picture.body(), contentType });
	}

	await dialog.getByRole('button', { name: 'Delete online pictures' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete the pictures of every table' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByText('Online pictures deleted')).toBeVisible();
	expect((await stranger.get(FaceURL)).status()).toBe(404);
	await stranger.dispose();
});

test(
	'a picture others may not see is left off its card and tokens, and the table still downloads',
	{
		tag: '@data-check'
	},
	async ({ page }, info) => {
		const dialog = await openExport(page, `held-${info.project.name}`);
		let refused = 0;
		await page.route('**/api/account/table-pictures/*', async (route) => {
			// The first token drawn, a PNG: cards are JPEGs.
			const token = route.request().postDataBuffer()?.[0] === 0x89;
			if (!token || refused) return route.continue();
			refused++;
			return route.fulfill({ status: 422, json: { state: 'removed' } });
		});
		const table = await downloaded(page, dialog);
		expect(refused).toBe(1);
		expect(inside(table, 'Bag').every((token) => token.CustomImage?.ImageURL)).toBe(true);
	}
);

test('an admin hides a picture by its link, and decides about it as a report', async ({
	page,
	baseURL
}, info) => {
	const username = newUsername();
	await page.goto('/account');
	await signInQuietly(page, `table-reported-${Date.now()}@example.com`, username);
	// A picture of its own, as a removed one stays removed for everybody; a whole page is too large.
	const corner = await page.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 } });
	const bytes = Buffer.concat([corner, Buffer.from(username)]);
	const hash = createHash('sha256').update(bytes).digest('hex');
	const put = await page.request.put(`/api/account/table-pictures/${hash}`, {
		data: bytes,
		headers: { 'Content-Type': 'application/octet-stream', Origin: baseURL! }
	});
	expect(put.status(), await put.text()).toBe(200);
	const { path } = (await put.json()) as { path: string };
	expect((await page.request.get(path)).status()).toBe(200);

	await signIn(page, listedAdmin(info, 25));
	await page.goto('/reports');
	await (await pageAction(page, 'Hide a picture by its link')).tap();
	const asks = page.getByRole('dialog', { name: 'Hide a picture by its link' });
	await asks.getByRole('textbox', { name: 'Link to the picture' }).fill(`${baseURL}${path}`);
	await asks.getByRole('button', { name: 'Confirm' }).tap();

	const report = page.getByRole('dialog', { name: 'A Tabletop Simulator picture' });
	await expect(report.getByTestId('report-about')).toContainText(username);
	expect((await page.request.get(path)).status()).toBe(404);
	// Deleting the report first would put the picture back.
	const drop = report.getByRole('button', { name: 'Delete report' });
	await expect(drop).toBeDisabled();
	await report.getByRole('button', { name: 'Remove it' }).tap();
	const removing = page.getByRole('dialog', { name: 'Remove this picture?' });
	await removing.getByRole('combobox', { name: 'Rule broken' }).tap();
	await page.getByRole('option', { name: "Illegal, or someone else's work" }).tap();
	await removing.getByRole('button', { name: 'Remove', exact: true }).tap();
	await expect(report).toContainText('An admin has already decided about this picture.');
	await expect(drop).toBeEnabled();
	expect((await page.request.get(path)).status()).toBe(404);
});
