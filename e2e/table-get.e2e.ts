import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { writeBson } from '../src/lib/core/tabletop-simulator/bson.test-support.ts';
import { openImport } from './library-actions.ts';
import { expectWayBack } from './shell.ts';

// A game straight from Steam, or from Tabletop Simulator's own folder (Trevor, 2027-01-01, picked
// "Both A and B now"). Steam is never asked here: the test answers for it.

const table = {
	SaveName: 'The Frozen Inn',
	ObjectStates: [
		{
			Name: 'Deck',
			Nickname: 'Roles',
			CustomDeck: {
				1: {
					FaceURL: 'https://pictures.example/sheet.png',
					BackURL: 'https://pictures.example/back.png',
					NumWidth: 2,
					NumHeight: 2
				}
			},
			ContainedObjects: [
				{ Name: 'Card', CardID: 100, Nickname: 'Landlady' },
				{ Name: 'Card', CardID: 101, Nickname: 'Frost' },
				{ Name: 'Card', CardID: 102, Nickname: 'Cook' }
			]
		}
	]
};
const summary = (page: Page) => page.getByTestId('table-import-summary');

const STEAM_LINK = 'https://steamcommunity.com/sharedfiles/filedetails/?id=3385562324';
const STEAM_FILE = 'https://cdn.steamusercontent.com/ugc/1/A/';

async function steamHas(page: Page, answer: object, file: Uint8Array = writeBson(table)) {
	const asked: unknown[] = [];
	await page.route('**/api/steam-game', (route) => {
		asked.push(route.request().postDataJSON());
		return route.fulfill({ json: answer });
	});
	await page.route(STEAM_FILE, (route) =>
		route.fulfill({
			body: Buffer.from(file),
			contentType: 'application/octet-stream',
			headers: { 'Access-Control-Allow-Origin': '*' }
		})
	);
	return asked;
}
const game = {
	id: '3385562324',
	name: 'The Frozen Inn',
	file: STEAM_FILE,
	size: writeBson(table).length,
	updated: Date.UTC(2026, 3, 30)
};

test('a Steam link brings its game in, and a wrong one says why', async ({ page }) => {
	await page.goto('/import-table');
	await expectWayBack(page);
	const link = page.getByTestId('steam-link');
	const find = page.getByRole('button', { name: 'Find', exact: true });
	await expect(find).toBeDisabled();
	await link.fill('https://steamcommunity.com/app/286160');
	await find.tap();
	await expect(page.getByText('Paste the link of a game on the Steam Workshop.')).toBeVisible();

	const asked = await steamHas(page, { game });
	await link.fill(STEAM_LINK);
	expect(asked).toEqual([]);
	await find.tap();
	const found = page.getByRole('dialog', { name: 'The Frozen Inn' });
	await expect(found).toContainText('Updated');
	expect(asked).toEqual([{ id: '3385562324' }]);
	await found.getByRole('button', { name: 'Get game' }).tap();
	await expect(summary(page)).toContainText('3 characters');

	// Another one, and back to this one without it.
	await page.getByRole('button', { name: 'Import another table' }).tap();
	await expect(link).toBeVisible();
	await page.getByRole('button', { name: 'Back to The Frozen Inn' }).tap();
	await expect(summary(page)).toBeVisible();
});

test('a Steam link given to Import is looked up on the page, and an old file is refused', async ({
	page
}) => {
	await page.goto('/library');
	await steamHas(page, { game }, new Uint8Array([0, 1, 0, 0, 0, 255, 255, 255, 255, 1, 0, 0]));
	await openImport(page);
	const box = page.getByRole('dialog', { name: 'Import', exact: true });
	await box.getByTestId('import-text').fill(STEAM_LINK);
	await box.getByRole('button', { name: 'Confirm' }).tap();
	await page.waitForURL('**/import-table');
	const found = page.getByRole('dialog', { name: 'The Frozen Inn' });
	await found.getByRole('button', { name: 'Get game' }).tap();
	await expect(page.getByText('Its file is damaged, or too old to read here.')).toBeVisible();
	await expect(found.getByRole('button', { name: 'Get game' })).toBeEnabled();
});

test.describe('on a computer', () => {
	test.use({
		userAgent:
			'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
	});

	test("the games in Tabletop Simulator's folder are listed, kept and forgotten", async ({
		page
	}) => {
		// The browser's own window can't be worked from a test, so it gives a folder of this site's.
		await page.addInitScript(() => {
			Object.assign(window, {
				showDirectoryPicker: async () =>
					(await navigator.storage.getDirectory()).getDirectoryHandle('Tabletop Simulator')
			});
		});
		await page.goto('/import-table');
		await page.evaluate(async (inn) => {
			let folder = await navigator.storage.getDirectory();
			for (const name of ['Tabletop Simulator', 'Mods', 'Workshop'])
				folder = await folder.getDirectoryHandle(name, { create: true });
			const list = [{ Directory: 'C:\\Mods\\Workshop\\1.json', Name: 'The Frozen Inn' }];
			const files = {
				'1.json': inn,
				'2.json': '{"SaveName": "Lantern Street"}',
				'notes.txt': 'not a game',
				'WorkshopFileInfos.json': JSON.stringify(list)
			};
			for (const [name, text] of Object.entries(files)) {
				const file = await (await folder.getFileHandle(name, { create: true })).createWritable();
				await file.write(text);
				await file.close();
			}
		}, JSON.stringify(table));

		await expect(page.getByText('My Games\\Tabletop Simulator')).toBeVisible();
		await page.getByRole('button', { name: 'Choose folder' }).tap();
		const games = page.getByTestId('own-games').getByRole('button');
		await expect(games).toHaveCount(2);

		await page.reload();
		await expect(games).toHaveCount(2);
		await page.getByRole('searchbox', { name: 'Search your games' }).fill('lantern');
		await expect(games).toHaveCount(1);
		await page.getByRole('searchbox', { name: 'Search your games' }).fill('');
		await games.filter({ hasText: 'The Frozen Inn' }).tap();
		await expect(summary(page)).toContainText('3 characters');

		await page.getByRole('button', { name: 'Import another table' }).tap();
		await page.getByTestId('page-actions').getByRole('button', { name: /^More/ }).tap();
		await page.getByRole('menuitem', { name: 'Forget folder' }).tap();
		await expect(games).toHaveCount(0);
		await page.reload();
		await page.getByRole('button', { name: 'Import another table' }).tap();
		await expect(page.getByRole('button', { name: 'Choose folder' })).toBeVisible();
	});

	test('a browser that only gives files lists the games among them', async ({ page }, testInfo) => {
		// Chromium asks before it hands over a whole folder, and never answers a test at a phone's size.
		test.skip(testInfo.project.name === 'phone', 'Only a computer has this folder.');
		await page.addInitScript(() => Reflect.deleteProperty(window, 'showDirectoryPicker'));
		const folder = testInfo.outputPath('Tabletop Simulator');
		const games = join(folder, 'Mods', 'Workshop');
		mkdirSync(games, { recursive: true });
		mkdirSync(join(folder, 'Saves'));
		writeFileSync(join(games, '1.json'), JSON.stringify(table));
		writeFileSync(join(folder, 'Saves', '2.json'), '{"SaveName": "A save"}');
		await page.goto('/import-table');
		const files = page.waitForEvent('filechooser');
		await page.getByRole('button', { name: 'Choose folder' }).tap();
		await (await files).setFiles(folder);
		const listed = page.getByTestId('own-games').getByRole('button');
		await expect(listed).toHaveCount(1);
		await listed.tap();
		await expect(summary(page)).toContainText('3 characters');
	});
});
