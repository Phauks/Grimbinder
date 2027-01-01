import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { writeBson } from '../src/lib/core/tabletop-simulator/bson.test-support.ts';
import { openImport } from './library-actions.ts';
import { expectWayBack } from './shell.ts';

// A Tabletop Simulator table's cards sorted into a game (Trevor, 2026-12-26, picked "A: Cards
// laid out"): its pictures come from where their maker put them, here answered by the test.

const SHEET = 'https://pictures.example/sheet.png';
const card = (CardID: number, Nickname = '', Description = '') => ({
	Name: 'Card',
	CardID,
	Nickname,
	Description
});
const table = {
	SaveName: 'The Frozen Inn',
	TabStates: { 0: { title: 'Rules', body: 'The guests win when the frost is gone.' } },
	ObjectStates: [
		{
			Name: 'Deck',
			Nickname: 'Roles',
			CustomDeck: {
				1: { FaceURL: SHEET, BackURL: 'https://gone.example/back.png', NumWidth: 2, NumHeight: 2 }
			},
			ContainedObjects: [
				card(100, 'Landlady', 'You have no ability.'),
				card(100, 'Landlady'),
				card(101),
				card(102, 'Cook', 'Each night, choose a guest to feed.')
			]
		},
		{
			Name: 'Bag',
			Nickname: 'Tokens',
			ContainedObjects: [
				{
					Name: 'Custom_Token',
					Nickname: 'Fed',
					Description: 'Cook',
					CustomImage: { ImageURL: 'https://gone.example/fed.png' }
				}
			]
		}
	]
};

async function importTable(page: Page, json: object = table) {
	await page.goto('/library');
	const sheet = await page.screenshot();
	await page.route('https://pictures.example/**', (route) =>
		route.fulfill({
			body: sheet,
			contentType: 'image/png',
			headers: { 'Access-Control-Allow-Origin': '*' }
		})
	);
	await page.route('https://gone.example/**', (route) => route.fulfill({ status: 404 }));
	await openImport(page);
	const box = page.getByRole('dialog', { name: 'Import', exact: true });
	await box.getByTestId('import-text').fill(JSON.stringify(json));
	await box.getByRole('button', { name: 'Confirm' }).tap();
	await page.waitForURL('**/import-table');
}

const tile = (page: Page, name: string) =>
	page.getByTestId('table-import-groups').getByRole('button', { name });
const summary = (page: Page) => page.getByTestId('table-import-summary');
const fields = (page: Page) => page.getByTestId('sort-picture');

/** Closes the card's window, which only a phone has: beside the cards there is none. */
async function closeCard(page: Page) {
	const close = page.getByRole('dialog').getByRole('button', { name: 'Close' });
	if (await close.isVisible()) await close.tap();
}

test("a table's cards are sorted into a draft game, with their pictures", async ({ page }) => {
	await importTable(page);
	await expect(page.getByRole('heading', { name: 'The Frozen Inn', level: 1 })).toBeVisible();
	await expectWayBack(page);
	await expect(summary(page)).toContainText('3 characters');
	await expect(summary(page)).toContainText('1 reminder');
	await expect(summary(page)).toContainText('1 left out');

	await page.getByRole('button', { name: '1 unfinished' }).tap();
	await fields(page).getByRole('textbox', { name: 'Name' }).fill('Frost');
	await fields(page).getByRole('combobox', { name: 'Team' }).tap();
	await page.getByRole('option', { name: 'Evil' }).tap();
	await closeCard(page);
	await expect(tile(page, 'Frost')).toBeVisible();
	await expect(page.getByRole('button', { name: '0 unfinished' })).toBeDisabled();

	await page.reload();
	await expect(tile(page, 'Frost')).toBeVisible();
	await page.getByRole('button', { name: 'Make draft' }).tap();
	await page.waitForURL('**/game-designer');
	await expect(page.getByText('Draft ready')).toBeVisible();

	const file = await page.evaluate(
		() => JSON.parse(localStorage.getItem('grim-games:mode-builder:v1')!).file
	);
	expect(file).toMatchObject({
		name: 'The Frozen Inn',
		about: 'Rules\n\nThe guests win when the frost is gone.',
		characters: [
			{ name: 'Landlady', team: 'good', special: [{ name: 'bag-duplicate' }] },
			{ name: 'Frost', team: 'evil' },
			{ name: 'Cook', reminders: ['Fed'] }
		]
	});
	for (const character of file.characters) expect(character.image).toMatch(/^data:image\//);
});

test('a whole deck is set at once, and another table asks before it replaces this one', async ({
	page
}) => {
	await importTable(page);
	const deck = page.getByRole('combobox', { name: 'Everything in Roles' });
	await deck.tap();
	await page.getByRole('option', { name: 'Leave all out' }).tap();
	await expect(summary(page)).toContainText('0 characters');
	await expect(page.getByRole('button', { name: 'Make draft' })).toBeDisabled();

	await importTable(page, { ...table, TabStates: {} });
	const asks = page.getByRole('alertdialog', { name: 'Sort The Frozen Inn instead?' });
	await asks.getByRole('button', { name: 'Cancel' }).tap();
	await expect(summary(page)).toContainText('0 characters');
});

test('a table opens in the room as its maker laid it out, with its pictures', async ({
	page,
	browser
}, testInfo) => {
	const [deck, bag] = table.ObjectStates;
	// A sheet too large to be checked whole, so only the part with these cards is copied.
	const sheet = { ...deck.CustomDeck![1], NumWidth: 4, NumHeight: 4 };
	await importTable(page, {
		...table,
		ObjectStates: [
			{
				...deck,
				CustomDeck: { 1: sheet },
				Transform: { posX: -5, posZ: 3, rotY: 180, rotZ: 180 }
			},
			{ ...bag, Transform: { posX: 5, posZ: 3, rotY: 180 } },
			{ Name: 'ScriptingTrigger' }
		]
	});
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.reload();
	await page.getByRole('button', { name: 'Open on table' }).tap();
	await page.waitForURL('**/open-table');
	await expect(page.getByText('The table is ready')).toBeVisible();
	// The reminder's picture and the cards' back are gone from where their maker put them.
	await expect(page.getByText("Couldn't copy 2 pictures")).toBeVisible();
	await expect(page.getByRole('heading', { name: 'The Frozen Inn' })).toBeVisible();

	const { code } = await page.evaluate(() => {
		const rooms = Object.values(localStorage).filter((value) => /"code":"\d{6}"/.test(value));
		return JSON.parse(rooms.find((value) => value.startsWith('{'))!) as { code: string };
	});
	const context = await browser.newContext({ ...testInfo.project.use });
	const bob = await context.newPage();
	await bob.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Bob"'));
	await bob.goto(`/join/${code}`);
	const pieces = bob.getByTestId('open-table-piece');
	await expect(pieces).toHaveCount(2);
	// The deck lies face down, so its cards are known to nobody until one is turned over.
	const surface = bob.getByTestId('open-table-surface');
	await expect(surface.getByRole('button', { name: /Landlady|Cook/ })).toHaveCount(0);
	await surface.getByRole('button', { name: 'Roles' }).tap();
	const picture = bob.waitForResponse((answer) => /\/table\/[0-9a-f]{64}$/.test(answer.url()));
	await bob.getByTestId('piece-actions').getByRole('button', { name: 'Turn over' }).tap();
	expect((await picture).status()).toBe(200);
	const shape = await bob.evaluate(
		async (url) => {
			const part = await createImageBitmap(await (await fetch(url)).blob());
			return part.width / part.height;
		},
		(await picture).url()
	);
	const { width, height } = page.viewportSize()!;
	expect(shape).toBeCloseTo((width * 3) / (height * 2), 1);
	// Whoever sees a picture can report it, and the form knows which room it is in.
	await bob.getByTestId('piece-actions').getByRole('button', { name: 'Report' }).tap();
	const form = bob.getByRole('dialog', { name: 'Report', exact: true });
	await expect(form.getByLabel('Title')).toHaveValue('Picture of Cook on a table');
	await expect(form).toContainText(code);
	await form.getByRole('button', { name: 'Cancel' }).tap();
	await expect(form).toBeHidden();
	if (await bob.getByRole('dialog').count()) await bob.keyboard.press('Escape');
	// Turned over whole, what was at the bottom is on top.
	await expect(surface.getByRole('button', { name: 'Cook' })).toBeVisible();
	await context.close();
});

test("a table's own scripts run once the host says so, and people press their buttons", async ({
	page,
	browser
}, testInfo) => {
	const block = { Name: 'BlockSquare', GUID: 'b10c00', Nickname: 'Dealer' };
	await importTable(page, {
		...table,
		LuaScript: `
			function onLoad()
				local box = getObjectFromGUID('b10c00')
				box.createButton({ label = 'Deal one', click_function = 'deal', width = 3000, height = 1500, font_size = 600 })
				box.setInvisibleTo({ 'Red' })
			end
			function deal(obj, color)
				getObjectFromGUID('dec000').deal(1, color)
				broadcastToAll(Player[color].steam_name .. ' has a card')
			end`,
		ObjectStates: [
			{
				...table.ObjectStates[0],
				GUID: 'dec000',
				Transform: { posX: -5, posZ: 3, rotY: 180, rotZ: 180 }
			},
			{ ...block, Transform: { posX: 5, posZ: -3, rotY: 180 } },
			...['White', 'Red'].map((FogColor, i) => ({
				Name: 'HandTrigger',
				FogColor,
				Transform: { posX: i * 20 - 10, posZ: -20, scaleX: 10, scaleZ: 5 }
			}))
		]
	});
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.reload();
	await page.getByRole('button', { name: 'Open on table' }).tap();
	const asks = page.getByRole('alertdialog', { name: "Run this table's scripts?" });
	const starting = page.waitForEvent('worker');
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	// Where they run has no way to the internet, this site or what the app keeps here.
	const reached = await (
		await starting
	).evaluate(async (site) => {
		const tried: [string, () => unknown][] = [
			['fetch', () => fetch(site)],
			[
				'script',
				() => (globalThis as unknown as { importScripts(url: string): void }).importScripts(site)
			],
			[
				'socket',
				() =>
					new Promise((open, fail) => {
						const socket = new WebSocket(site.replace('http', 'ws'));
						socket.onopen = open;
						socket.onerror = fail;
					})
			],
			[
				'storage',
				() =>
					new Promise((open, fail) => {
						const asked = indexedDB.open('grim-games-table-scripts');
						asked.onsuccess = open;
						asked.onerror = fail;
					})
			],
			['caches', () => caches.keys()]
		];
		const through: string[] = [];
		for (const [name, reach] of tried)
			try {
				await reach();
				through.push(name);
			} catch {
				// As it should be.
			}
		return through;
	}, new URL('/', page.url()).href);
	expect(reached).toEqual([]);
	await expect(page.getByRole('button', { name: 'Deal one' })).toBeVisible();

	const { code } = await page.evaluate(() => {
		const rooms = Object.values(localStorage).filter((value) => /"code":"\d{6}"/.test(value));
		return JSON.parse(rooms.find((value) => value.startsWith('{'))!) as { code: string };
	});
	const context = await browser.newContext({ ...testInfo.project.use });
	const bob = await context.newPage();
	await bob.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Bob"'));
	await bob.goto(`/join/${code}`);
	await bob.getByRole('button', { name: 'Deal one' }).tap();
	await expect(page.getByText('Bob has a card').first()).toBeVisible();
	// He came later, and is told all the same what the scripts let the host's device have.
	await expect(bob.getByTestId('open-table-status')).toHaveText('Host can see all hidden cards');
	// The card is Bob's alone to see.
	await expect(bob.getByTestId('open-table-hand').getByRole('button')).toHaveCount(1);
	await expect(page.getByTestId('open-table-hand').getByRole('button')).toHaveCount(0);

	// They start again by themselves when the host's page is loaded anew.
	const button = bob.getByRole('button', { name: 'Deal one' });
	const before = (await button.getAttribute('data-script'))!;
	await page.reload();
	await expect(button).not.toHaveAttribute('data-script', before);
	await button.tap();
	await expect(bob.getByTestId('open-table-hand').getByRole('button')).toHaveCount(2);
	await context.close();
});

// A game straight from Steam, or from Tabletop Simulator's own folder (Trevor, 2027-01-01, picked
// "Both A and B now"). Steam is never asked here: the test answers for it.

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
