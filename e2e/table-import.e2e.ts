import { readFile } from 'node:fs/promises';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { itemAction, libraryItem, libraryTable, openImport } from './library-actions.ts';
import { expectWayBack } from './shell.ts';
import { signInQuietly } from './sign-in.ts';
import { openTableSession, openTableView } from './table-rooms.ts';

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

/** Puts the imported table in a room, for Ann. */
async function openOnTable(page: Page) {
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.reload();
	await page.getByRole('button', { name: 'Open on table' }).tap();
}

/** Someone else at the table, on a device of their own. */
async function bobComes(page: Page, browser: Browser, testInfo: TestInfo) {
	const { code } = await page.evaluate(() => {
		const rooms = Object.values(localStorage).filter((value) => /"code":"\d{6}"/.test(value));
		return JSON.parse(rooms.find((value) => value.startsWith('{'))!) as { code: string };
	});
	const context = await browser.newContext({ ...testInfo.project.use });
	const bob = await context.newPage();
	await bob.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Bob"'));
	await bob.goto(`/join/${code}`);
	return { bob, code };
}

test("a table's cards are sorted into a draft game, with their pictures", async ({ page }) => {
	await importTable(page);
	await expect(page.getByRole('heading', { name: 'The Frozen Inn', level: 1 })).toBeVisible();
	await expectWayBack(page);
	await expect(summary(page)).toContainText('3 characters');
	await expect(summary(page)).toContainText('1 reminder');
	await expect(summary(page)).toContainText('1 left out');

	// A card keeps its own shape in its tile, here a square of a picture of the screen.
	const { width, height } = page.viewportSize()!;
	await expect
		.poll(async () => {
			const shape = await tile(page, 'Landlady').getByTestId('table-picture').boundingBox();
			return shape ? Math.abs(shape.width / shape.height - width / height) : 1;
		})
		.toBeLessThan(0.02);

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
	await openOnTable(page);
	await page.waitForURL('**/open-table');
	await expect(page.getByText('The table is ready')).toBeVisible();
	// The reminder's picture and the cards' back are gone from where their maker put them.
	await expect(page.getByText("Couldn't copy 2 pictures")).toBeVisible();
	await expect(page.getByRole('heading', { name: 'The Frozen Inn' })).toBeVisible();

	const { bob, code } = await bobComes(page, browser, testInfo);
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
	await bob.context().close();
});

test('any card is read up close, and the host can close the list of them all', async ({
	page,
	browser
}, testInfo) => {
	// Two devices, through every way to a card.
	test.slow();
	const [deck] = table.ObjectStates;
	const at = (posX: number) => ({ Transform: { posX, posZ: 3, rotY: 180 } });
	const hidden = { Transform: { posX: 5, posZ: 3, rotY: 180, rotZ: 180 } };
	const [landlady, , , cook] = deck.ContainedObjects;
	const loose = { ...landlady, Name: 'CardCustom', CustomDeck: deck.CustomDeck, ...at(-5) };
	await importTable(page, {
		...table,
		ObjectStates: [
			loose,
			{ ...loose, ...cook, Name: 'CardCustom', ...at(0) },
			{ ...deck, ...hidden }
		]
	});
	await openOnTable(page);
	await expect(page.getByText('The table is ready')).toBeVisible();
	const { bob } = await bobComes(page, browser, testInfo);

	// From the table, with the arrows going through what lies face up.
	const surface = bob.getByTestId('open-table-surface');
	await surface.getByRole('button', { name: 'Landlady' }).tap();
	await bob.getByRole('button', { name: 'Read Landlady' }).tap();
	const reader = bob.getByRole('dialog').filter({ has: bob.getByTestId('card-reader') });
	await expect(reader.getByRole('heading', { name: 'Landlady' })).toBeVisible();
	await expect(reader).toContainText('You have no ability.');
	await expectAccessible(bob);
	await reader.getByRole('button', { name: 'Next card' }).tap();
	await expect(reader).toContainText('Each night, choose a guest to feed.');
	await bob.keyboard.press('ArrowRight');
	await expect(reader.getByRole('heading', { name: 'Landlady' })).toBeVisible();
	await reader.getByRole('button', { name: 'Close' }).tap();
	await expect(reader).toBeHidden();
	if (await bob.getByRole('dialog').count()) await bob.keyboard.press('Escape');
	await expect(bob.getByRole('dialog')).toHaveCount(0);

	// What lies face down never opens, however it is asked for.
	await surface.getByRole('button', { name: 'Roles' }).tap();
	await expect(bob.getByRole('button', { name: 'Read Roles' })).toBeDisabled();
	if (await bob.getByRole('dialog').count()) await bob.keyboard.press('Escape');
	await expect(bob.getByRole('dialog')).toHaveCount(0);

	// With a mouse, for as long as Alt is held.
	await surface.getByRole('button', { name: 'Cook' }).hover();
	await bob.keyboard.down('Alt');
	await expect(bob.getByTestId('card-peek')).toBeVisible();
	await surface.getByRole('button', { name: 'Roles' }).hover();
	await expect(bob.getByTestId('card-peek')).toHaveCount(0);
	await bob.keyboard.up('Alt');

	// Every card of the game once, found by what is written about it.
	await openTableView(bob, 'Cards');
	const list = bob.getByTestId('open-table-cards');
	await expect(list.getByRole('button', { name: /Landlady|Cook|^Card$/ })).toHaveCount(3);
	await expectAccessible(bob);
	await list.getByRole('searchbox').fill('feed');
	await expect(list.getByRole('button', { name: 'Landlady' })).toHaveCount(0);
	await list.getByRole('button', { name: 'Cook' }).tap();
	await expect(reader.getByRole('heading', { name: 'Cook' })).toBeVisible();

	// The host closes the list, and the card being read from it with it.
	await openTableSession(page);
	const shows = page.getByTestId('open-table-cards-show').getByText('Show the list of cards');
	await shows.tap();
	await expect(reader).toBeHidden();
	await expect(list).toContainText('The host has hidden the cards');
	await shows.tap();
	await expect(list.getByRole('button', { name: 'Cook' })).toBeVisible();
	await bob.context().close();
});

// Trevor, 2027-01-01 (M254): an import becomes a table of our own, kept in the Library.
test('a table is kept in the Library, opened from there and saved as it stands', async ({
	page
}) => {
	test.slow();
	const [deck] = table.ObjectStates;
	const faceDown = { posX: 0, posZ: 0, rotY: 180, rotZ: 180 };
	await importTable(page, { ...table, ObjectStates: [{ ...deck, Transform: faceDown }] });
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.reload();
	await page.getByRole('button', { name: 'Save to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeDisabled();

	const kept = (name: string) =>
		libraryTable(page).getByRole('button', { name: new RegExp(`^${name}`) });
	await page.goto('/library');
	await kept('The Frozen Inn').tap();
	await libraryItem(page, 'The Frozen Inn').getByRole('button', { name: 'Open on table' }).tap();
	await page.waitForURL('**/open-table');
	await expect(page.getByText('The table is ready')).toBeVisible();
	const surface = page.getByTestId('open-table-surface');
	await surface.getByRole('button', { name: 'Roles' }).tap();
	await page.getByTestId('piece-actions').getByRole('button', { name: 'Turn over' }).tap();
	// A phone has the piece's buttons in a sheet over the table.
	if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
	await expect(surface.getByRole('button', { name: 'Cook' })).toBeVisible();

	await openTableSession(page);
	await page.getByRole('button', { name: 'Save to Library' }).tap();
	const asks = page.getByRole('dialog', { name: 'Save to Library' });
	await expect(asks.getByRole('textbox', { name: 'Name' })).toHaveValue('The Frozen Inn');
	await asks.getByRole('textbox', { name: 'Name' }).fill('Half way');
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText('Saved to your Library')).toBeVisible();

	// The new one has the deck as it was left, its pictures still where their maker put them.
	await page.goto('/library');
	await expect(kept('The Frozen Inn')).toBeVisible();
	await kept('Half way').tap();
	const loading = page.waitForEvent('download');
	await (await itemAction(libraryItem(page, 'Half way'), 'Download')).tap();
	const file = JSON.parse(await readFile(await (await loading).path(), 'utf8'));
	expect(file).toMatchObject({ kind: 'table', name: 'Half way', imported: true });
	expect(file.pieces).toHaveLength(1);
	expect(file.pieces[0].down).not.toBe(true);
	expect(JSON.stringify(file.pieces)).toContain(SHEET);
});

test('our server gets the pictures a browser may not read, once someone is signed in @data-check', async ({
	page
}) => {
	const [deck] = table.ObjectStates;
	const link = 'https://files.timwi.de/roles.png';
	const listed = {
		...table,
		ObjectStates: [
			{ ...deck, CustomDeck: { 1: { ...deck.CustomDeck![1], FaceURL: link, BackURL: link } } }
		]
	};
	await importTable(page, listed);
	const picture = await page.screenshot();
	const asked: unknown[] = [];
	await page.route('**/api/table-picture-fetch', (route) => {
		asked.push(route.request().postDataJSON());
		return route.fulfill({ body: picture, contentType: 'image/png' });
	});
	const images = () =>
		page.evaluate(
			() =>
				(
					JSON.parse(localStorage.getItem('grim-games:mode-builder:v1')!).file.characters as {
						image?: string;
					}[]
				).filter(({ image }) => image?.startsWith('data:image/')).length
		);

	await page.getByRole('button', { name: 'Make draft' }).tap();
	await expect(page.getByText('Sign in first to copy more of them.')).toBeVisible();
	await page.waitForURL('**/game-designer');
	expect(await images()).toBe(0);
	expect(asked).toEqual([]);

	await signInQuietly(page, `table-${crypto.randomUUID()}@example.com`);
	await importTable(page, listed);
	await page.getByRole('button', { name: 'Make draft' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await page.waitForURL('**/game-designer');
	await expect.poll(images).toBe(3);
	// One sheet is asked for once, and its link is in no address.
	expect(asked).toEqual([{ link }]);
});

test("a table's own scripts run once the host says so, and people press their buttons", async ({
	page,
	browser
}, testInfo) => {
	// 15 s alone, and over 30 beside other tests.
	test.slow();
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
	await openOnTable(page);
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

	const { bob } = await bobComes(page, browser, testInfo);
	await bob.getByRole('button', { name: 'Deal one' }).tap();
	await expect(page.getByText('Bob has a card').first()).toBeVisible();
	// He came later, and is told all the same what the scripts let the host's device have.
	await expect(bob.getByTestId('open-table-status')).toHaveText('Host can see all hidden cards');
	// The card is Bob's alone to see.
	await expect(bob.getByTestId('open-table-held')).toHaveCount(1);
	await expect(page.getByTestId('open-table-held')).toHaveCount(0);

	// They start again by themselves when the host's page is loaded anew.
	const button = bob.getByRole('button', { name: 'Deal one' });
	const before = (await button.getAttribute('data-script'))!;
	await page.reload();
	await expect(button).not.toHaveAttribute('data-script', before);
	await button.tap();
	await expect(bob.getByTestId('open-table-held')).toHaveCount(2);
	await bob.context().close();
});

test("a game's own screens open large from the table, and each person sees their own", async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await importTable(page, {
		...table,
		XmlUI: `
			<Panel>
				<Panel width="300" height="160" rectAlignment="UpperRight" color="#223344">
					<Text color="white">Your turn</Text>
					<Button id="pass" onClick="pass" visibility="White" width="200" height="50"
						rectAlignment="LowerCenter">Pass</Button>
				</Panel>
				<TableLayout width="300" height="120" rectAlignment="LowerLeft">
					<Row><Cell columnSpan="2"><Dropdown id="map" onValueChanged="told">
						<Option selected="true">Small map</Option><Option>Large map</Option>
					</Dropdown></Cell></Row>
					<Row>
						<Cell><InputField id="team" onEndEdit="told" placeholder="Team name"/></Cell>
						<Cell><Toggle id="fast" onValueChanged="told" textColor="white">Fast</Toggle></Cell>
					</Row>
				</TableLayout>
			</Panel>`,
		LuaScript: `
			function pass(player) broadcastToAll(player.steam_name .. ' passed') end
			function told(player, value, id) broadcastToAll(id .. ': ' .. value) end
			function choose(player, value, id)
				getObjectFromGUID('b10c00').UI.setAttribute('chosen', 'text', 'Chosen: ' .. id)
			end`,
		ObjectStates: [
			{ ...table.ObjectStates[0], Transform: { posX: -14, posZ: 8, rotY: 180 } },
			{
				...{ Name: 'BlockSquare', GUID: 'b10c00', Nickname: 'Heroes', Locked: true },
				Transform: { posX: 0, posZ: 0, rotY: 180, scaleX: 3, scaleZ: 3 },
				XmlUI: `
					<Panel width="300" height="200" color="#553311" position="0 0 -60">
						<Text id="chosen" rectAlignment="UpperCenter" height="60" color="white">Choose a hero</Text>
						<HorizontalLayout height="80" rectAlignment="LowerCenter" spacing="10">
							<Button id="Knight" onClick="Global/choose">Knight</Button>
							<Button id="Witch" onClick="Global/choose">Witch</Button>
						</HorizontalLayout>
					</Panel>`
			},
			...['White', 'Red'].map((FogColor, i) => ({
				Name: 'HandTrigger',
				FogColor,
				Transform: { posX: i * 20 - 10, posZ: -20, scaleX: 10, scaleZ: 5 }
			}))
		]
	});
	await openOnTable(page);
	await page
		.getByRole('alertdialog', { name: "Run this table's scripts?" })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	const onTable = page.getByTestId('open-table-screen');
	await expect(onTable).toBeVisible();

	// Pressed on the table it opens large, and what is pressed there shows on the table.
	await onTable.getByText('Choose a hero').click();
	const knight = page.getByRole('button', { name: 'Knight', exact: true });
	await expect(knight).toBeVisible();
	await knight.tap();
	await expect(onTable).toContainText('Chosen: Knight');
	if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');

	const { bob } = await bobComes(page, browser, testInfo);
	await expect(bob.getByTestId('open-table-screen')).toContainText('Chosen: Knight');

	// What goes over the whole view has a place in the panel, and covers nothing.
	for (const own of [page, bob]) {
		await openTableView(own, 'Screens');
		await expect(own.getByText('Your turn')).toBeVisible();
	}
	await expect(bob.getByRole('button', { name: 'Pass' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Pass' }).tap();
	const told = (words: string) =>
		expect(bob.getByText(words).filter({ visible: true }).first()).toBeVisible();
	await told('Ann passed');

	// A drop-down, a switch and something to write in, each told to the script and kept.
	const map = page.getByTestId('open-table-large-screen').locator('select');
	await map.selectOption('Large map');
	await told('map: Large map');
	await expect(map).toHaveValue('1');
	const fast = page.getByRole('switch', { name: 'Fast' });
	await fast.getByText('Fast').tap();
	await told('fast: True');
	await expect(fast).toBeChecked();
	const tick = await fast.locator('svg').boundingBox();
	const box = await fast.locator('.tick').boundingBox();
	expect(tick!.y).toBeGreaterThanOrEqual(box!.y);
	expect(tick!.y + tick!.height).toBeLessThanOrEqual(box!.y + box!.height);
	await page.getByRole('button', { name: 'Team name' }).tap();
	await page.getByRole('dialog').getByRole('textbox').fill('Foxes');
	await page.getByRole('dialog').getByRole('textbox').press('Enter');
	await told('team: Foxes');
	await expect(page.getByRole('button', { name: 'Foxes' })).toBeVisible();
	await bob.context().close();
});
