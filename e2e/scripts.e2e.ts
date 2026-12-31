import { itemAction, libraryItem, openImport } from './library-actions.ts';
import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { openCustomSheet, pickScript, toBoard } from './new-game.ts';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';
import {
	answerSite,
	BOTC,
	botcAnswer,
	botcHas,
	haveSites,
	LISTS,
	listOf,
	listsHave,
	NAMES
} from './script-sites.ts';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { crampedTables, openFilter } from './tables.ts';

const homebrew = [
	{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
	'barkeep',
	'cardcounter',
	{
		id: 'stormwarden',
		name: 'Storm Warden',
		team: 'townsfolk',
		ability: 'Each night, choose a player: they are safe from the Beast tonight.'
	},
	'folkhero',
	'apothecary',
	'outlaw'
];

/** The details beside the list (over it on a phone). */
const details = (page: Page) => page.getByRole('complementary', { name: 'Script details' });
const detailsName = (page: Page) => page.getByTestId('script-details-name');

/** The sources menu beside the title (Trevor, 2026-10-18): any sources, on or off. */
const sourcePicker = (page: Page) => page.getByRole('button', { name: /^Sources:/ });
const sourceMenu = (page: Page) => page.getByTestId('search-sources');

// BotC Scripts is in the Library and finds nothing; tests that need more say so.
test.beforeEach(async ({ page }) => {
	await botcHas(page);
	await page.route('**/api/workshop/items', (route) => route.fulfill({ json: { items: [] } }));
});

/**
 * Import lives in the Library (Trevor, 2026-10-17: what the user added); Search only
 * finds scripts. Opens the Library, then Import's one dialog (link, JSON and file).
 */
async function addScript(page: Page) {
	await page.goto('/library');
	await openImport(page);
}

/** Saves a script file from the Library, then opens Search, which shows the latest saved. */
async function uploadThenSearch(page: Page, script: unknown[], mimeType = 'application/json') {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType,
		buffer: Buffer.from(JSON.stringify(script))
	});
	await expect(libraryItem(page, (script[0] as { name: string }).name)).toBeVisible();
	await page.goto('/workshop/search#kind=script');
}

async function noSidewaysScroll(page: Page) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

test('Search finds scripts: saved ones stay in the Library, off its list', async ({ page }) => {
	await page.goto('/workshop/search#kind=script');
	await expect(detailsName(page)).toHaveText('None');
	// The base three are always in New game, so never here.
	await expect(sourcePicker(page)).toContainText('BotC Scripts');
	await expect(page.getByTestId('picker-status')).toHaveText('None');
	await expect(page.getByRole('button', { name: /^First Round/ })).toHaveCount(0);
	// Adding scripts is the Library's (Trevor, 2026-10-17).
	await expect(page.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);

	await uploadThenSearch(page, homebrew);
	await expect(page.getByTestId('picker-status')).toHaveText('None');
	await page.reload();
	await expect(page.getByTestId('picker-status')).toHaveText('None');
});

test('Save is one toggle: un-saving asks first, and the script stays shown', async ({ page }) => {
	await listsHave(page, homebrew);
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Storm Front/ }).tap();
	await expect(detailsName(page)).toHaveText('Storm Front');
	await expect(details(page)).toBeVisible();
	// The details show the script as players see it: names and abilities by type (Trevor).
	const sheet = page.getByTestId('script-sheet');
	await expect(sheet).toContainText('Storm Warden');
	await expect(sheet).toContainText('they are safe from the Beast tonight');
	await expect(sheet.getByRole('button', { name: 'Citizens', exact: true })).toBeVisible();
	// Its source stays as listed, saved or not: the Save toggle shows it is saved (Trevor,
	// 2026-10-19).
	const rows = page.getByRole('row').filter({ hasText: 'Storm Front' });
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Village Lists');
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'false');
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Village Lists');
	await expect(rows).not.toContainText('Saved');
	await noSidewaysScroll(page);

	const size = async () => {
		const box = await saveToggle(page).boundingBox();
		return box && { width: box.width, height: box.height };
	};
	const before = await size();
	await saveToggle(page).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Remove from saved?' });
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'false');
	expect(await size()).toEqual(before);
	await expect(detailsName(page)).toHaveText('Storm Front');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Village Lists');
	await expect(details(page).getByRole('button', { name: 'Share script' })).toBeEnabled();

	// Saved again from the same details.
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	// Where the details slide over the list (under 56rem wide, phone and tablet portrait), Back
	// hides them; beside the list there is no Back and they stay.
	const covered = await backToList(page);
	await expect(details(page)).toBeVisible({ visible: !covered });
});

/** A just-added script's dialog in the Library. */
const added = (page: Page, name: string) => page.getByRole('dialog', { name });

/** Save in the details: pressed when the script is saved. */
const saveToggle = (page: Page) => details(page).getByRole('button', { name: 'Save', exact: true });

/** Phones: the details cover the list until Back. */
/** Taps the details' Back when it shows (the details cover the list); true when it did. */
async function backToList(page: Page): Promise<boolean> {
	const back = details(page).getByRole('button', { name: 'Back', exact: true });
	if (!(await back.isVisible())) return false;
	await back.tap();
	return true;
}

test('a pasted script with a typo is checked, then saved anyway', async ({ page }) => {
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog.getByLabel('Link or JSON').fill(JSON.stringify([...homebrew, 'card_reeder']));
	await dialog.getByRole('button', { name: 'Confirm' }).tap();

	const check = page.getByRole('dialog', { name: 'Script check' });
	await expect(check).toContainText('Not loaded');
	await expect(check).toContainText('Did you mean Card Reader');
	await check.getByRole('button', { name: 'Confirm' }).tap();
	await expect(added(page, 'Storm Front')).toContainText('Trevor');
	await expect(added(page, 'Storm Front')).toContainText('Pasted');
});

test('hand-edited script JSON with comments and trailing commas is saved', async ({ page }) => {
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog
		.getByLabel('Link or JSON')
		.fill(
			'[\n  // made by hand\n  { "id": "_meta", "name": "Hand Made", },\n  "cardcounter", "bellringer", "railroadtycoon", "outlaw", /* more */\n]'
		);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(added(page, 'Hand Made')).toContainText('Card Counter');
	await expect(added(page, 'Hand Made')).toContainText('Bell Ringer');
	await noSidewaysScroll(page);
	// None of them changes how the game is won (Trevor, 2026-12-28: "If no special win conditions
	// in a game, do not show special win conditions section").
	await page.goto('/new-game');
	await pickScript(page, 'Hand Made');
	const win = page.getByTestId('script-preview').getByTestId('how-to-win');
	await expect(win.getByText('Normal Win Conditions')).toBeVisible();
	await expect(win.getByText('Special Win Conditions')).toHaveCount(0);
});

test('script checks name setup changes and partners missing from the script', async ({ page }) => {
	const handMade = [
		{ id: '_meta', name: 'Hand Made' },
		'cardcounter',
		'bellringer',
		'railroadtycoon',
		'outlaw'
	];
	await listsHave(page, handMade);
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Hand Made/ }).tap();
	await expect(page.getByTestId('script-sheet')).toContainText('Card Counter');
	// The Railroad Tycoon changes setup; the Bell Ringer needs the Cattle Baron, who isn't here.
	await expect(page.getByTestId('script-checks')).toContainText('Railroad Tycoon');
	await expect(page.getByTestId('script-warnings')).toContainText('Bell Ringer');
	await expect(page.getByTestId('script-warnings')).toContainText('Cattle Baron');
	await expect(page.getByTestId('script-warnings')).toContainText('not on the script');
	await noSidewaysScroll(page);
});

test('a script file is saved straight away when nothing needs checking', async ({ page }) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/octet-stream',
		buffer: Buffer.from(JSON.stringify(homebrew))
	});
	await expect(page.getByRole('dialog', { name: 'Script check' })).toHaveCount(0);
	await expect(added(page, 'Storm Front')).toContainText('storm-front.json');
	// A load that worked needs no message (Trevor).
	// (A toast; the details' own "Saved" heading over the name is not one.)
	await expect(page.getByRole('status').filter({ hasText: 'Saved Storm Front' })).toHaveCount(0);
});

test("a script's own character is tagged Custom beside its name, official ones aren't", async ({
	page
}) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(homebrew))
	});
	const row = (id: string) => page.locator(`[data-character="${id}"]`).first();
	await expect(row('stormwarden').getByTestId('custom-tag')).toHaveText('Custom');
	await expect(row('barkeep')).toBeVisible();
	await expect(row('barkeep').getByTestId('custom-tag')).toHaveCount(0);
});

test("a homebrew character shows its own image, and the generic token when that won't load", async ({
	page
}) => {
	// Elven Court (GrayPockets) names its homebrew set as each character's "edition", which
	// once made the app look for icons it doesn't ship and show nothing at all.
	const own = 'https://art.example/brownie_g.png';
	const dead = 'https://art.example/missing.png';
	const pixel = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
		'base64'
	);
	await page.route(own, (route) => route.fulfill({ contentType: 'image/png', body: pixel }));
	await page.route(dead, (route) => route.fulfill({ status: 404 }));
	const court = [
		{ id: '_meta', name: 'Elf Hall' },
		{ ...(homebrew[3] as object), edition: 'elfhall', image: [dead] },
		{
			id: 'brownie',
			name: 'Brownie',
			team: 'townsfolk',
			edition: 'elfhall',
			ability: 'You start knowing a player.',
			image: [own]
		},
		'outlaw'
	];
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'elf-hall.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(court))
	});
	const icon = (id: string) => page.locator(`[data-character="${id}"] .ring img`).first();
	await expect(icon('brownie')).toHaveAttribute('src', own);
	await expect(icon('stormwarden')).toHaveAttribute(
		'src',
		/\/data\/icons\/generic\/character\.svg$/
	);
	await expect
		.poll(() => icon('stormwarden').evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
});

test('a BotC Scripts link typed in Search is listed, then saved', async ({ page }) => {
	const [name, author] = ['Storm Front', 'Trevor'];
	await answerSite(page, BOTC, (asked) =>
		// Only the link finds it: the script is asked for by its number.
		asked.has('script')
			? botcAnswer(asked, [{ number: 42, name, author, versions: { '1.2.0': homebrew } }])
			: listOf([])
	);
	await page.goto('/workshop/search#kind=script');
	await page.getByLabel('Search scripts').fill('https://botcscripts.com/script/42');
	// It is listed as its own row; Save is in its details' header.
	await page.getByRole('button', { name: /^Storm Front/ }).tap();
	await expect(detailsName(page)).toHaveText('Storm Front');
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	const source = 'https://www.botcscripts.com/script/42/1.2.0';
	await expect(details(page).getByRole('link', { name: 'BotC Scripts 1.2.0' })).toHaveAttribute(
		'href',
		source
	);
	// A button in the details' header opens it at its source too (Trevor, 2026-10-23).
	await expect(
		details(page).getByRole('link', { name: "Open the script's source page" })
	).toHaveAttribute('href', source);
});

test('a link to a community script that came with the app opens it from BotC Scripts', async ({
	page
}) => {
	// Those links name the script's BotC Scripts number. None is built in since 2026-12-25.
	await answerSite(page, BOTC, (asked) => {
		expect(asked.get('script')).toBe('42');
		return botcAnswer(asked, [
			{ number: 42, name: 'Storm Front', versions: { '1.2.0': homebrew } }
		]);
	});
	await page.goto('/play#k=42');
	await expect(page.getByRole('heading', { name: 'Storm Front', level: 1 })).toBeVisible();
});

// No description, no section.
test('a script without a description has no Description section', async ({ page }) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'plain.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify([{ id: '_meta', name: 'Plain' }, 'barkeep', 'outlaw']))
	});
	await expect(libraryItem(page, 'Plain')).toBeVisible();
	await expect(page.getByTestId('script-copy')).toBeVisible();
	await expect(page.getByTestId('sheet-description')).toHaveCount(0);
});

test('a script from a file has no source page: its Source names the file', async ({ page }) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'my-script.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify([{ id: '_meta', name: 'From A File' }, 'barkeep', 'outlaw']))
	});
	await expect(libraryItem(page, 'From A File')).toBeVisible();
	const details = page.getByTestId('script-details');
	await expect(details.getByText('my-script.json', { exact: true })).toBeVisible();
	await expect(details.getByRole('link', { name: 'my-script.json' })).toHaveCount(0);
});

test("a pasted link to a connector's site is read through our Worker", async ({ page }) => {
	await haveSites(page, NAMES);
	const asked: string[] = [];
	await answerSite(page, NAMES, (params) => {
		asked.push(String(params));
		const id = params.get('id')!;
		const page = `https://names.example.org/s/${id}`;
		return { version: 1, script: { id, name: '', author: '', json: homebrew, page } };
	});
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog
		.getByLabel('Link or JSON')
		.fill('https://names.example.org/s/storm-front/script.json');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Storm Front')).toBeVisible();
	expect(asked).toEqual(['id=storm-front']);
	// Saved with its page, as the Library's script dialog shows.
	const saved = page.getByRole('dialog', { name: 'Storm Front' });
	await expect(saved.getByRole('link', { name: 'Named Scripts' })).toHaveAttribute(
		'href',
		'https://names.example.org/s/storm-front'
	);
});

test('a link the browser may not read explains how to paste instead', async ({ page }) => {
	await page.route('https://scripts.example/blocked.json', (route) => route.abort('failed'));
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	const load = dialog.getByRole('button', { name: 'Confirm' });
	await dialog.getByLabel('Link or JSON').fill('https://scripts.example/blocked.json');
	await expect(dialog.getByRole('button', { name: 'Open link' })).toBeDisabled();
	// The app's own font is in, or the buttons change width as it arrives.
	await page.evaluate(() => document.fonts.ready);
	const before = await load.boundingBox();
	await load.tap();
	await expect(dialog).toContainText('use Paste');
	await expect(dialog.getByRole('button', { name: 'Open link' })).toBeEnabled();
	// The error line is reserved, so the button does not move.
	expect(await load.boundingBox()).toEqual(before);
	// It opens the site in a new tab (that site is unreachable here, so only the tab is seen).
	const popup = page.waitForEvent('popup');
	await dialog.getByRole('button', { name: 'Open link' }).tap();
	await popup;
});

test('a share link saves its script and clears the hash', async ({ page }) => {
	await page.goto(`/workshop/search#s=${await encodeSharedScript(homebrew)}`);
	await expect(detailsName(page)).toHaveText('Storm Front');
	await expect(page).toHaveURL(/\/workshop\/search$/);
});

test('a saved script is shared by QR code and link, with no code to type', async ({
	page,
	context
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/library');
	// Codes are only for joining a game (Trevor, 2026-10-16).
	await openImport(page);
	const add = page.getByRole('dialog', { name: 'Import', exact: true });
	await expect(add.getByLabel('Link or JSON')).toBeVisible();
	await expect(add.getByRole('button', { name: 'Upload File', exact: true })).toBeVisible();
	await expect(add.getByRole('button', { name: 'Code' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(homebrew))
	});
	const script = added(page, 'Storm Front');

	// One screen: QR code and link.
	await (await itemAction(script, 'Share')).tap();
	const dialog = page.getByRole('dialog', { name: 'Share', exact: true });
	const qr = dialog.getByRole('img', { name: 'QR code for Storm Front' });
	await expect(qr).toBeVisible();
	// No logo: the script's name sits in the middle of the QR code (Trevor, 2026-10-19).
	await expect(qr.getByTestId('qr-name')).toHaveText('Storm Front');
	await expect(qr.getByTestId('script-logo')).toHaveCount(0);
	await expect(dialog.getByTestId('share-url')).toHaveValue(/\/play#c=\d{6}$/);
	await expect(dialog.getByTestId('share-digits')).toHaveCount(0);
	// One icon beside the link copies it; no success popup.
	await dialog.getByRole('button', { name: 'Copy link' }).tap();
	await expect(page.getByText('Link copied')).toHaveCount(0);
	// The link opens the player view, with the script in the hash (never the query string).
	const link = await page.evaluate(() => navigator.clipboard.readText());
	expect(link).toMatch(/^http:\/\/localhost:\d+\/play#c=\d{6}$/);
	await noSidewaysScroll(page);

	// The link is kept while the script is unchanged: opening Share again asks nothing new.
	const asked: string[] = [];
	page.on('request', (r) => {
		if (r.url().includes('/api/share')) asked.push(r.url());
	});
	await page.keyboard.press('Escape');
	await (await itemAction(script, 'Share')).tap();
	await expect(dialog.getByTestId('share-url')).toHaveValue(link);
	expect(asked).toEqual([]);

	// Another phone opens the link, as from the QR code.
	const other = await context.newPage();
	await other.goto(new URL(link).pathname + new URL(link).hash);
	await expect(other.getByRole('heading', { name: 'Storm Front', level: 1 })).toBeVisible();
});

test("a script's logo sits in the middle of its QR code, and its name if the logo fails", async ({
	page
}, testInfo) => {
	const logo = 'https://logos.example/storm-front.svg';
	const missing = 'https://logos.example/missing.svg';
	await page.route(logo, (route) =>
		route.fulfill({
			contentType: 'image/svg+xml',
			body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'
		})
	);
	await page.route(missing, (route) => route.abort());
	const share = async (name: string, logoLink: string) => {
		await page.goto('/library');
		await page.getByLabel('Script file').setInputFiles({
			name: 'script.json',
			mimeType: 'application/json',
			buffer: Buffer.from(
				JSON.stringify([
					{ id: '_meta', name, author: 'Trevor', logo: logoLink },
					...homebrew.slice(1)
				])
			)
		});
		await (await itemAction(added(page, name), 'Share')).tap();
		return page
			.getByRole('dialog', { name: 'Share', exact: true })
			.getByRole('img', { name: `QR code for ${name}` });
	};

	const qr = await share('Storm Front', logo);
	const center = qr.getByTestId('qr-center');
	await expect(center.getByTestId('script-logo')).toHaveAttribute('data-logo', logo);
	await expect(center.getByTestId('qr-name')).toHaveCount(0);
	// The logo covers under 10% of the code, so it still scans at the highest correction.
	const [code, middle] = await Promise.all([qr.boundingBox(), center.boundingBox()]);
	expect((middle!.width * middle!.height) / (code!.width * code!.height)).toBeLessThan(0.1);
	// The backing covers whole squares of the code (Trevor, 2026-10-23: no slivers round it),
	// and the logo sits over exactly those squares.
	const backing = qr.getByTestId('qr-backing');
	for (const edge of ['x', 'y', 'width', 'height']) {
		expect(Number.isInteger(Number(await backing.getAttribute(edge)))).toBe(true);
	}
	const drawn = (await backing.boundingBox())!;
	expect(Math.abs(drawn.x - middle!.x)).toBeLessThan(1);
	expect(Math.abs(drawn.width - middle!.width)).toBeLessThan(1);
	await qr.screenshot({ path: testInfo.outputPath('qr.png') });

	// A logo that fails to load leaves the name instead, never an empty square.
	const broken = await share('Calm Front', missing);
	await expect(broken.getByTestId('qr-name')).toHaveText('Calm Front');
});

test('dropping a script file anywhere on the Library saves it; Search takes no drops', async ({
	page
}) => {
	const drop = async (name: string, type: string, body: string) => {
		const data = await page.evaluateHandle(
			({ name, type, body }) => {
				const transfer = new DataTransfer();
				transfer.items.add(new File([body], name, { type }));
				return transfer;
			},
			{ name, type, body }
		);
		await page.dispatchEvent('main', 'dragenter', { dataTransfer: data });
		await expect(page.getByTestId('drop-overlay')).toHaveClass(/active/, { timeout: 2000 });
		await page.dispatchEvent('main', 'drop', { dataTransfer: data });
	};

	// Search finds scripts, it doesn't add them (Trevor, 2026-10-17).
	await page.goto('/workshop/search#kind=script');
	await expect(
		drop('storm-front.json', 'application/json', JSON.stringify(homebrew))
	).rejects.toThrow();
	await expect(detailsName(page)).toHaveText('None');

	await page.goto('/library');
	await drop('song.mp3', 'audio/mpeg', 'isn’t a script');
	// Said in a toast, so nothing on the page moves.
	await expect(
		page
			.getByRole('status')
			.filter({ hasText: 'song.mp3 isn’t a script. Scripts are .json files.' })
	).toBeVisible();
	await expect(page.getByRole('dialog', { name: 'Storm Front' })).toHaveCount(0);

	// A photo (or PDF) of a printed sheet is read like Take a Photo's (plan M54).
	await drop('photo.png', 'image/png', 'not a photo');
	const photo = page.getByRole('dialog', { name: 'Script from a photo' });
	await expect(photo).toBeVisible();
	await photo.getByRole('button', { name: 'Cancel' }).tap();
	await expect(photo).toHaveCount(0);

	await drop('storm-front.json', 'application/json', JSON.stringify(homebrew));
	await expect(page.getByRole('dialog', { name: 'Storm Front' })).toBeVisible();
	await expect(page.getByTestId('drop-overlay')).not.toHaveClass(/active/);
});

test('BotC Scripts can be browsed, searched, sorted and filtered, then a result saved', async ({
	page
}) => {
	const searches: string[] = [];
	const tb = [
		'barkeep',
		'cardcounter',
		'pianoplayer',
		'impostor',
		'folkhero',
		'apothecary',
		'outlaw'
	];
	const row = (number: number, name: string, json: unknown[] = [{ id: '_meta', name }, ...tb]) => ({
		number,
		name,
		author: 'Someone',
		versions: { '1.0.0': json }
	});
	await answerSite(page, BOTC, (asked) => {
		if (!asked.has('script')) searches.push(decodeURIComponent(String(asked)));
		return botcAnswer(
			asked,
			asked.get('q')
				? [row(1900, 'Storm Front', homebrew)]
				: [row(1, 'Most Voted One'), row(2, 'Most Voted Two')]
		);
	});

	await page.goto('/workshop/search#kind=script');
	await expect(sourcePicker(page)).toContainText('BotC Scripts');
	const status = page.getByTestId('picker-status');
	await expect(status).toHaveText('2 on BotC Scripts · most votes');
	const table = page.getByRole('table', { name: 'Scripts' });
	// The site's columns, with the characters counted from the script.
	const first = table.locator('tbody tr').first();
	await expect(first).toContainText('Most Voted One');
	await expect(first.locator('[data-col="characters"]')).toHaveText('7');
	// Phones keep Name, Author and Type; Chars and Likes give way (Filters keeps theirs).
	const phone = test.info().project.name === 'phone';
	if (!phone) await expect(first.locator('[data-col="likes"]')).toHaveText('5');

	// A search waits for a pause in typing.
	await page.getByLabel('Search scripts').pressSequentially('storm');
	await expect(status).toHaveText('1 on BotC Scripts · most votes');

	// One Filters button in the header row: Teensyville scripts with the Outlaw.
	await (await openFilter(table, 'Type')).getByLabel('Teensyville').tap();
	await expect.poll(() => searches.at(-1)).toBe('page=1&q=storm&type=Teensyville');
	await page.keyboard.press('Escape');
	await (
		await openFilter(table, 'Chars')
	)
		.getByRole('region', { name: 'Includes characters' })
		.getByRole('button', { name: 'Choose' })
		.tap();
	const picker = page.getByRole('dialog', { name: 'Includes' });
	await picker.getByRole('button', { name: 'Outlaw', exact: true }).tap();
	await picker.getByRole('button', { name: 'Done' }).tap();
	await expect.poll(() => searches.at(-1)).toBe('page=1&q=storm&type=Teensyville&include=outlaw');
	await expect(table.getByRole('button', { name: 'Filters (2 set)' })).toBeVisible();

	await expect((await openFilter(table, 'Chars')).getByTestId('filter-include')).toContainText(
		'Outlaw'
	);
	await page.keyboard.press('Escape');
	// One request on opening, one after typing paused, one per filter.
	expect(searches).toEqual([
		'page=1',
		'page=1&q=storm',
		'page=1&q=storm&type=Teensyville',
		'page=1&q=storm&type=Teensyville&include=outlaw'
	]);

	// Chars sorts what is loaded, without asking the site again. (Likes and No. give way on
	// phones and tablets.)
	if (!phone) {
		const chars = table.getByRole('columnheader', { name: 'Chars' });
		await chars.getByRole('button', { name: 'Chars', exact: true }).tap();
		await expect(chars).toHaveAttribute('aria-sort', 'ascending');
		expect(searches).toHaveLength(4);
	}

	// Tapping a result shows its characters beside the list, no modal; nothing saves until Save.
	await expect(detailsName(page)).toHaveText('None');
	await table.getByRole('button', { name: /^Storm Front/ }).tap();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(detailsName(page)).toHaveText('Storm Front');
	await expect(details(page)).toContainText('Storm Warden');
	await expect(details(page)).toContainText('Outlaw');
	await expect(details(page).getByRole('link', { name: 'BotC Scripts 1.0.0' })).toHaveAttribute(
		'href',
		'https://www.botcscripts.com/script/1900/1.0.0'
	);
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	await expect(detailsName(page)).toHaveText('Storm Front');
	await noSidewaysScroll(page);
});

/** One script on BotC Scripts, in one version. */
const numbered = (name: string, author = 'Trevor') => ({
	number: 1900,
	name,
	author,
	versions: { '1.0.0': [{ id: '_meta', name, author }, ...homebrew.slice(1)] }
});
const stormFront = numbered('Storm Front');

/** A site names this many scripts, Script_0 and on. */
async function manyNames(page: Page, count: number) {
	await haveSites(page, NAMES);
	const scripts = Array.from({ length: count }, (_, i) => ({ id: `s-${i}`, name: `Script ${i}` }));
	await answerSite(page, NAMES, () => listOf(scripts));
}

/** A Script Tool link, built the way TPI's Script Tool builds them. */
function scriptToolLink(script: unknown[]): string {
	const payload = gzipSync(Buffer.from(JSON.stringify(script))).toString('base64');
	return `https://script.bloodontheclocktower.com/?script=${encodeURIComponent(payload)}`;
}

const teensy = [
	{ id: '_meta', name: 'Little Hamlet', author: 'Someone Small' },
	'cardcounter',
	'pianoplayer',
	'privateeye',
	'bookkeeper',
	'deputy',
	'folkhero',
	'loner',
	'apothecary',
	'peepingtom',
	'outlaw'
];

// Every First Round character: a full-size script.
const bigTown = [
	{ id: '_meta', name: 'Big Town', author: 'Someone Big' },
	...['barkeep', 'bookkeeper', 'privateeye', 'cardcounter', 'pianoplayer', 'cardreader'],
	...['coroner', 'deputy', 'telegraphoperator', 'newlywed', 'gunfighter', 'sheriff', 'saloonowner'],
	...[
		'hiredhand',
		'impostor',
		'loner',
		'folkhero',
		'apothecary',
		'peepingtom',
		'righthand',
		'railroadtycoon',
		'outlaw'
	]
];

test('Play starts a new game with a found script, without saving it', async ({ page }) => {
	await listsHave(page, bigTown);
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Big Town/ }).tap();
	await expect(detailsName(page)).toHaveText('Big Town');
	await details(page).getByRole('button', { name: 'Play', exact: true }).tap();

	// New game opens with it chosen (Trevor, 2026-10-17: the Library stays what was saved).
	await expect(page).toHaveURL(/\/new-game$/);
	// On the Custom side of the Script card (Trevor, 2026-12-22).
	const collection = page.getByTestId('script-collection');
	const field = page.getByTestId('script-choice');
	await expect(page.getByTestId('script-import')).toBeVisible();
	await expect(field).toHaveText('Big Town');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	// Still offered after a reload, and never saved. The connector lists it too, further down.
	await page.goto('/new-game');
	await expect(collection).toHaveText('Last Orders');
	await expect(field).toHaveText('First Round');
	await openCustomSheet(page);
	const sheet = page.getByTestId('script-sheet');
	const recent = sheet.getByRole('region', { name: 'Recent' });
	await expect(recent.getByRole('button').filter({ hasText: 'Big Town' })).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Big Town/ }).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'false');
});

test('a Script Tool link is read from the link itself, with no request', async ({ page }) => {
	const requests: string[] = [];
	page.on('request', (r) => {
		if (r.url().includes('bloodontheclocktower.com')) requests.push(r.url());
	});
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog.getByLabel('Link or JSON').fill(scriptToolLink(teensy));
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Little Hamlet')).toBeVisible();
	expect(requests).toEqual([]);
});

test('a Script Tool share link, encoded twice as the official site writes them, adds its homebrew too', async ({
	page
}) => {
	const requests: string[] = [];
	page.on('request', (r) => {
		if (r.url().includes('bloodontheclocktower.com')) requests.push(r.url());
	});
	// The official Scripts page links like this: the gzipped, base64 JSON URL-encoded twice.
	const payload = gzipSync(Buffer.from(JSON.stringify(homebrew))).toString('base64');
	const link = `https://script.bloodontheclocktower.com/?script=${encodeURIComponent(encodeURIComponent(payload))}`;
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog.getByLabel('Link or JSON').fill(link);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Storm Front')).toBeVisible();
	// The homebrew character comes through as in pasted JSON.
	await expect(added(page, 'Storm Front')).toContainText('Storm Warden');
	expect(requests).toEqual([]);
});

test('more BotC Scripts results load by themselves when the list end comes near', async ({
	page
}) => {
	const pages: number[] = [];
	await answerSite(page, BOTC, (asked) => {
		const n = Number(asked.get('page'));
		pages.push(n);
		const scripts = Array.from({ length: 30 }, (_, i) => {
			const name = `Page ${n} Script ${i + 1}`;
			return { number: n * 100 + i, name, json: [{ id: '_meta', name }, 'cardcounter', 'outlaw'] };
		});
		return { ...listOf(scripts), count: 60, hasMore: n < 2 };
	});
	await page.goto('/workshop/search#kind=script');
	const table = page.getByRole('table', { name: 'Scripts' });
	await expect(table).toContainText('Page 1 Script 30');
	// No More button (Trevor, 2026-10-17): scrolling to the end loads the next page.
	await expect(page.getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
	await table.locator('tbody tr').last().scrollIntoViewIfNeeded();
	await expect(table).toContainText('Page 2 Script 30');
	await table.locator('tbody tr').last().scrollIntoViewIfNeeded();
	// The site has no more, so nothing else is asked for.
	await expect.poll(() => pages).toEqual([1, 2]);
	await noSidewaysScroll(page);
});

test('a BotC Scripts result offers its other versions, and says when a newer one is out', async ({
	page
}) => {
	const content = (version: string) => [
		{ id: '_meta', name: 'Storm Front', author: 'Trevor' },
		...homebrew.slice(1),
		...(version === '1.1.0' ? ['saloonowner'] : [])
	];
	let release: () => void = () => {};
	const held = new Promise<void>((done) => (release = done));
	const versions = { '1.1.0': content('1.1.0'), '1.0.0': content('1.0.0') };
	const found = { number: 1900, name: 'Storm Front', found: '1.0.0', versions };
	await answerSite(page, BOTC, async (asked) => {
		const answer = botcAnswer(asked, [found]);
		if (asked.get('version') === '1.1.0') await held;
		return answer;
	});

	await page.goto('/workshop/search#kind=script');
	await page
		.getByRole('table', { name: 'Scripts' })
		.getByRole('button', { name: /^Storm Front/ })
		.tap();
	await expect(detailsName(page)).toHaveText('Storm Front');
	await expect(page.getByTestId('script-sheet')).toContainText('Barkeep');
	// Scrolling the details keeps Back (phones) and the script's name pinned at the top.
	const top = details(page).getByTestId('script-details-top');
	const pinnedAt = (await top.boundingBox())!.y;
	await page.locator('.pane-scroll').evaluate((el) => el.scrollTo(0, el.scrollHeight));
	await expect.poll(async () => (await top.boundingBox())!.y).toBeLessThanOrEqual(pinnedAt);
	await expect(detailsName(page)).toBeInViewport();
	const paneTop = (await details(page).boundingBox())!.y;
	expect((await top.boundingBox())!.y).toBeGreaterThanOrEqual(paneTop - 1);
	await page.locator('.pane-scroll').evaluate((el) => el.scrollTo(0, 0));
	// Checks are rows of the main info, the counts on one line.
	await expect(details(page).getByTestId('script-checks')).toContainText('Citizens');
	await expect(page.getByRole('button', { name: 'Script checks' })).toHaveCount(0);
	// Where the details cover the list (phones), the table's sticky header never shows on top.
	await expect
		.poll(() =>
			page.evaluate(() => {
				const head = document.querySelector('[data-testid="picker-table"] thead');
				const pane = document.querySelector('aside.pane');
				if (!head || !pane) return 'missing';
				const h = head.getBoundingClientRect();
				const p = pane.getBoundingClientRect();
				const [x, y] = [h.left + h.width / 2, h.top + h.height / 2];
				// Beside the list (wide screens), or still sliding in over it (phones).
				if (p.left > h.left + 1) return p.left >= h.right ? 'not covered' : 'sliding';
				if (y < p.top || y > p.bottom) return 'not covered';
				// The covered list is inert, which hides it from hit tests: lift that to look.
				const list = head.closest<HTMLElement>('[inert]');
				if (list) list.inert = false;
				const top = document.elementFromPoint(x, y);
				if (list) list.inert = true;
				return pane.contains(top) ? 'not covered' : 'header on top';
			})
		)
		.toBe('not covered');
	// The site has 1.1.0: the details say so, in space kept for it.
	const newer = details(page).getByTestId('newer-version').getByRole('button');
	await expect(newer).toHaveText('Newer: 1.1.0');
	// "Newer" sits under the version picker, which keeps a readable width (Trevor, 2026-10-17).
	const picker = details(page).getByRole('combobox', { name: 'Version' });
	const [pickBox, newerBox] = [await picker.boundingBox(), await newer.boundingBox()];
	expect(pickBox && newerBox && newerBox.y >= pickBox.y + pickBox.height - 1).toBe(true);
	expect(pickBox && pickBox.width >= newerBox!.width).toBe(true);
	await expect(page.getByTestId('script-sheet')).not.toContainText('Saloon Owner');
	await newer.tap();
	release();
	await expect(details(page).getByRole('combobox', { name: 'Version' })).toContainText('1.1.0');
	await expect(details(page).getByRole('link', { name: 'BotC Scripts 1.1.0' })).toHaveAttribute(
		'href',
		'https://www.botcscripts.com/script/1900/1.1.0'
	);
	await expect(page.getByTestId('script-sheet')).toContainText('Saloon Owner');
	await expect(newer).toBeHidden();

	// Previous versions are listed too, and can be viewed again.
	await details(page).getByRole('combobox', { name: 'Version' }).tap();
	await page.getByRole('option', { name: '1.0.0', exact: true }).tap();
	await expect(page.getByTestId('script-sheet')).not.toContainText('Saloon Owner');
	// Print, beside Share, prints the version shown.
	await page.evaluate(() => {
		window.print = () => {
			const sheet = document.querySelector('[data-testid="print-sheet"]');
			(window as unknown as { printed: string }).printed = sheet?.textContent ?? '';
		};
	});
	await details(page).getByRole('button', { name: 'Print script' }).tap();
	await page
		.getByRole('dialog', { name: 'Print script' })
		.getByRole('button', { name: `Print ${APP_NAME} Sheet` })
		.tap();
	await page
		.getByRole('dialog', { name: `Print ${APP_NAME} Sheet` })
		.getByRole('button', { name: 'Print', exact: true })
		.tap();
	// Printing first waits up to five seconds for the sheet and its icons, so poll longer than that.
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed), {
			timeout: 15_000
		})
		.toContain('Storm Warden');
	const printed = await page.evaluate(() => (window as unknown as { printed: string }).printed);
	expect(printed).toContain('1.0.0');
	expect(printed).not.toContain('Saloon Owner');
	// Saving keeps the version shown.
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	await expect(details(page).getByRole('link', { name: 'BotC Scripts 1.0.0' })).toBeVisible();
	await noSidewaysScroll(page);
});

test('a long list is drawn a page at a time as it scrolls', async ({ page }) => {
	await manyNames(page, 250);
	await page.goto('/workshop/search#kind=script');
	// The count is the whole list; only the first page of rows is built.
	await expect(page.getByTestId('picker-status')).toHaveText('250 scripts');
	const rows = page
		.getByRole('table', { name: 'Scripts' })
		.locator('tbody tr:not(.more-rows, .empty)');
	await expect(rows).toHaveCount(100);
	// The rows not drawn yet keep their space, so a scroll never stops at a page's end
	// (Trevor, 2026-10-18: it only went on once he let go).
	const scroller = page.locator('.data-table .scroll');
	const full = await scroller.evaluate((box) => box.scrollHeight);
	await rows.last().scrollIntoViewIfNeeded();
	await expect(rows).toHaveCount(200);
	expect(Math.abs((await scroller.evaluate((box) => box.scrollHeight)) - full)).toBeLessThan(
		full * 0.05
	);
	expect(full).toBeGreaterThan((await rows.first().boundingBox())!.height * 200);
	await rows.last().scrollIntoViewIfNeeded();
	await expect(rows).toHaveCount(250);
	// A new search starts again at one page.
	await page.getByLabel('Search scripts').fill('1');
	await expect(page.getByTestId('picker-status')).toHaveText('133 scripts');
	await expect(rows).toHaveCount(100);
});

test('a site that only names its scripts loads each one when it is opened, and links to its page', async ({
	page
}) => {
	const asked: string[] = [];
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await haveSites(page, NAMES);
	await answerSite(page, NAMES, async (params) => {
		const id = params.get('id');
		const [name, author] = ['Stone and Salt', 'Someone'];
		const link = 'https://names.example.org/s/stone-and-salt';
		if (!id) {
			return listOf([
				{
					id: 'stone-and-salt',
					name,
					author,
					page: link,
					characters: ['quarrywarden', 'cardcounter']
				},
				{ id: 'lanterns', name: 'Lanterns', author: 'Another' }
			]);
		}
		asked.push(id);
		await held;
		const warden = {
			id: 'quarrywarden',
			name: 'Quarry Warden',
			team: 'townsfolk',
			ability: 'Night 1: Learn a number: how many steps from the Beast to its nearest Henchman.'
		};
		const json = [{ id: '_meta', name, author }, warden, 'cardcounter', 'outlaw'];
		return { version: 1, script: { id, name, author, json, page: link } };
	});
	await page.goto('/workshop/search#kind=script');
	await expect(page.getByTestId('picker-status')).toHaveText('2 scripts');
	await page.getByLabel('Search scripts').fill('salt');
	await expect(page.getByTestId('picker-status')).toHaveText('1 script');
	expect(asked).toEqual([]);
	await page
		.getByRole('table', { name: 'Scripts' })
		.getByRole('button', { name: /^Stone and Salt/ })
		.tap();
	await expect(detailsName(page)).toHaveText('Stone and Salt');
	const source = details(page).getByRole('link', { name: 'Named Scripts', exact: true });
	await expect(source).toHaveAttribute('href', 'https://names.example.org/s/stone-and-salt');
	// While the script loads, its characters are not first shown in a line, and the space is
	// never blank: it says the script is loading (Trevor, 2026-10-17).
	await expect(page.getByTestId('script-loading')).toBeVisible();
	await expect(page.getByTestId('script-characters')).toHaveCount(0);
	release();
	await expect(page.getByTestId('script-sheet')).toContainText('Quarry Warden');
	await expect(page.getByTestId('script-sheet')).toContainText('nearest Henchman');
	await expect(page.getByTestId('script-loading')).toHaveCount(0);
	expect(asked).toEqual(['stone-and-salt']);
	// Saved, its Source is unchanged and still links to its page; nothing is fetched again.
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	await expect(source).toHaveAttribute('href', 'https://names.example.org/s/stone-and-salt');
	expect(asked).toEqual(['stone-and-salt']);
	await noSidewaysScroll(page);
});

test('the results table headers never overlap, even on a phone', async ({ page }) => {
	await botcHas(page, stormFront);
	await page.goto('/workshop/search#kind=script');
	await expect(page.getByRole('button', { name: /^Storm Front/ })).toBeVisible();
	// Every sort and filter button in the header row: inside its own column, clear of the rest.
	const problems = await page.locator('thead').evaluate((head) => {
		const boxes = [...head.querySelectorAll('button')]
			.map((button) => ({
				name: button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '',
				box: button.getBoundingClientRect(),
				cell: button.closest('th, td')!.getBoundingClientRect()
			}))
			.filter(({ box }) => box.width > 0);
		const found: string[] = [];
		const slack = 0.5;
		for (const button of head.querySelectorAll('button')) {
			// A squeezed button spills its label and arrows under its neighbour.
			if (button.scrollWidth > button.clientWidth + 1) {
				found.push(
					`${button.getAttribute('aria-label') ?? button.textContent?.trim()} spills over`
				);
			}
		}
		for (const { name, box, cell } of boxes) {
			if (box.left < cell.left - slack || box.right > cell.right + slack) {
				found.push(`${name} leaves its column`);
			}
		}
		boxes.forEach((a, i) =>
			boxes.slice(i + 1).forEach((b) => {
				const apart =
					a.box.right <= b.box.left + slack ||
					b.box.right <= a.box.left + slack ||
					a.box.bottom <= b.box.top + slack ||
					b.box.bottom <= a.box.top + slack;
				if (!apart) found.push(`${a.name} overlaps ${b.name}`);
			})
		);
		return found;
	});
	expect(problems).toEqual([]);
	await noSidewaysScroll(page);
});

test('Import is one box for a link or JSON, and the layout never moves', async ({ page }) => {
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	const box = dialog.getByLabel('Link or JSON');
	const confirm = dialog.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	// Measured once the app's font has loaded: Confirm measured in the fallback font is
	// narrower (CI, run 40601200983: 123.9 wide before, 140.3 after).
	await page.evaluate(() => document.fonts.ready);
	const before = await confirm.boundingBox();
	await box.fill('https://scripts.example/a.json');
	await expect(confirm).toBeEnabled();
	await box.fill(JSON.stringify(homebrew));
	expect(await confirm.boundingBox()).toEqual(before);
	await confirm.tap();
	await expect(dialog).toBeHidden();
	await expect(libraryItem(page, 'Storm Front')).toBeVisible();
	await noSidewaysScroll(page);
});

test('Upload File in the Import dialog adds the chosen file straight away', async ({ page }) => {
	await addScript(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	const chooser = page.waitForEvent('filechooser');
	await dialog.getByRole('button', { name: 'Upload File', exact: true }).tap();
	await (
		await chooser
	).setFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(homebrew))
	});
	await expect(dialog).toBeHidden();
	await expect(libraryItem(page, 'Storm Front')).toBeVisible();
});

test('a Search script shares before it is saved, and Save changes nothing but itself', async ({
	page
}) => {
	await botcHas(page, stormFront);
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Storm Front/ }).tap();
	const top = details(page).getByTestId('script-details-top');
	await expect(top.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
	// Share is for any shown script, saved or not (Trevor, 2026-10-19).
	await expect(top.getByRole('button', { name: 'Share script' })).toBeEnabled();
	// Saving left Play, Print and Share flashing off and on (Trevor, 2026-10-19).
	await top.evaluate((el) => {
		const seen: string[] = [];
		(window as unknown as { seen: string[] }).seen = seen;
		new MutationObserver((records) => {
			for (const r of records) {
				const target = r.target as Element;
				const name = target.getAttribute?.('aria-label') ?? target.nodeName;
				if (r.type === 'attributes') seen.push(`${name} ${r.attributeName}`);
				else if (r.addedNodes.length || r.removedNodes.length) seen.push(`${name} children`);
			}
		}).observe(el, {
			attributes: true,
			attributeFilter: ['disabled', 'aria-disabled', 'data-disabled'],
			childList: true,
			subtree: true
		});
	});
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	await page.waitForTimeout(300);
	expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
	await top.getByRole('button', { name: 'Share script' }).tap();
	await expect(
		page.getByRole('dialog', { name: 'Share', exact: true }).getByTestId('share-url')
	).toHaveValue(/#/);
});

test('Save in a Search script header puts the script in the Library', async ({ page }) => {
	await botcHas(page, stormFront);
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Storm Front/ }).tap();
	// The controls are in the pinned header with the name (Trevor, 2026-10-18), not under the list.
	const top = details(page).getByTestId('script-details-top');
	for (const name of ['Play', 'Save']) {
		await expect(top.getByRole('button', { name, exact: true })).toBeVisible();
	}
	await expect(page.getByTestId('picker-more').getByRole('button')).toHaveCount(0);
	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	await page.goto('/library');
	await expect(page.getByRole('button', { name: /Storm Front/ }).first()).toBeVisible();
});

test('a narrow table keeps its header to one line, with every filter behind Filters', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'phone', 'only phones drop columns');
	await botcHas(page, stormFront);
	await page.goto('/workshop/search#kind=script');
	const table = page.getByRole('table', { name: 'Scripts' });
	await expect(table.getByRole('button', { name: /^Storm Front/ })).toBeVisible();
	// Trevor, 2026-10-18: Name, Chars, Likes, No. and Columns stacked on five lines. The header
	// is one line (Trevor, 2026-12-23, "Open lines"), and Filters has every column's filter.
	const head = (await table.locator('thead').boundingBox())!;
	const filters = table.getByRole('button', { name: /^Filters/ });
	expect(head.height).toBeLessThanOrEqual((await filters.boundingBox())!.height + 2);
	await (await openFilter(table, 'Likes')).getByRole('button', { name: 'Back' }).tap();
	const list = page.getByRole('dialog', { name: 'Filters', exact: true });
	// Back puts the focus on the row it came from.
	await expect(list.getByRole('button', { name: /^Likes/ })).toBeFocused();
	await expect(list.getByRole('button', { name: /^No\./ })).toBeVisible();
	await expect(list.getByRole('button', { name: /^Columns/ })).toBeVisible();
});

test('the results table keeps room for each name and for Filters at every width', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'tablet', 'it sets its own widths');
	await botcHas(page, stormFront);
	await page.goto('/workshop/search#kind=script');
	const table = page.getByRole('table', { name: 'Scripts' });
	await expect(table.getByRole('button', { name: /^Storm Front/ })).toBeVisible();
	const cramped: string[] = [];
	for (const width of [360, 600, 700, 820, 1024, 1180, 1366, 1600]) {
		await page.setViewportSize({ width, height: 900 });
		await expect(table.getByRole('button', { name: /^Filters/ })).toBeVisible();
		cramped.push(...(await crampedTables(page)));
	}
	expect(cramped).toEqual([]);
});

test('on a phone each Search row is two lines: the whole name, then Author and Type', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'phone', 'only phones split rows');
	const name = 'The Storm Front Over Ravenswood';
	await botcHas(page, { ...numbered(name, 'Andrew Nathenson'), type: 'Teensyville' });
	await page.goto('/workshop/search#kind=script');
	const table = page.getByRole('table', { name: 'Scripts' });
	const row = table.locator('tbody tr').filter({ hasText: name });
	await expect(row).toBeVisible();
	// Trevor, 2026-10-19: names were cut to three letters ("One ...") beside Author and Type.
	const title = row.locator('.script-name .name');
	expect(await title.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
	const [nameCell, author, type] = await Promise.all(
		['name', 'author', 'kind'].map((col) => row.locator(`[data-col="${col}"]`).boundingBox())
	);
	expect(author!.y).toBeGreaterThanOrEqual(nameCell!.y + nameCell!.height - 1);
	expect(Math.round(type!.y)).toBe(Math.round(author!.y));
	await expect(row.locator('[data-col="author"]')).toHaveText('Andrew Nathenson');
	await expect(row.locator('[data-col="kind"]')).toHaveText('Teensyville');
	// Author and Type keep their sort and filter.
	await table.getByRole('button', { name: /^Sort/ }).tap();
	const sort = page.getByRole('dialog', { name: 'Sort by' });
	await sort.getByRole('button', { name: 'Author' }).tap();
	await expect(table.getByRole('button', { name: 'Sort by: Author, ascending' })).toBeVisible();
	await sort.getByRole('button', { name: 'Author' }).tap();
	await expect(table.getByRole('button', { name: 'Sort by: Author, descending' })).toBeVisible();
	await sort.getByRole('button', { name: 'Close' }).tap();
	await (await openFilter(table, 'Type')).getByRole('button', { name: 'Close' }).tap();
	await row.screenshot({ path: 'test-results/search-row-phone.png' });
	await page.locator('main').screenshot({ path: 'test-results/search-phone.png' });
	await noSidewaysScroll(page);
});

test('Sources: all of them by default, the Workshop and each connector a toggle', async ({
	page
}) => {
	await haveSites(page, BOTC, LISTS);
	await answerSite(page, LISTS, () => listOf([]));
	await page.addInitScript(() => {
		if (!localStorage.getItem('e2e:first')) localStorage.removeItem('grim-games:scripts:sources');
		localStorage.setItem('e2e:first', '1');
	});
	await page.goto('/workshop/search#kind=script');
	await expect(sourcePicker(page)).toContainText('All sources');
	await sourcePicker(page).tap();
	const menu = sourceMenu(page);
	const source = (name: string) => menu.getByRole('checkbox', { name, exact: true });
	for (const name of ['All sources', 'Workshop', 'BotC Scripts', 'Village Lists']) {
		await expect(source(name)).toBeChecked();
	}
	await menu.getByText('BotC Scripts', { exact: true }).tap();
	await expect(source('BotC Scripts')).not.toBeChecked();
	await expect(source('All sources')).not.toBeChecked();
	await page.keyboard.press('Escape');
	// Remembered on the device.
	await expect(sourcePicker(page)).toContainText('2 sources');
	await page.reload();
	await expect(sourcePicker(page)).toContainText('2 sources');
	await sourcePicker(page).tap();
	await menu.getByText('Workshop', { exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(sourcePicker(page)).toHaveAccessibleName('Sources: Village Lists');
	await page.reload();
	await expect(sourcePicker(page)).toHaveAccessibleName('Sources: Village Lists');
	await noSidewaysScroll(page);
});

// Trevor, 2026-12-24, picked "A: Offered in the list": no script site is built in, so the empty
// list offers the Workshop's.
test('with no script site yet, the list offers the ones to add, and adding one lists its scripts', async ({
	page
}) => {
	await haveSites(page);
	const { item: id, file } = BOTC;
	const about = 'Search the scripts people share on BotC Scripts.';
	const shared = {
		...{
			id,
			kind: 'connector',
			name: file.name,
			about,
			game: 'wildheart-last-orders',
			tags: [],
			ai: { parts: [] }
		},
		...{ author: 'Wildheart', version: 1, published: 1, updated: 1, downloads: 2, favourites: 0 },
		...{ access: 'everyone', needs: [], lately: { downloads: 0, favourites: 0 } }
	};
	await page.route('**/api/workshop/items', (route) =>
		route.fulfill({ json: { items: [shared] } })
	);
	const checksum = await workshopChecksum(file);
	await page.route(`**/api/workshop/items/${id}/download`, (route) =>
		route.fulfill({ json: { id, version: 1, file, checksum } })
	);
	await answerSite(page, BOTC, (asked) => botcAnswer(asked, [stormFront]));
	await page.goto('/workshop/search#kind=script');
	const sites = page.getByTestId('script-sites');
	await expect(sites.getByRole('heading', { name: 'Add a script site' })).toBeVisible();
	await expect(sites).toContainText(about);
	await expect(sites.getByRole('link', { name: 'BotC Scripts' })).toHaveAttribute(
		'href',
		`/workshop/${id}`
	);
	await noSidewaysScroll(page);
	await page.screenshot({ path: test.info().outputPath('script-sites.png') });
	// Typing searches what there is, which says it found none.
	await page.getByLabel('Search scripts').fill('storm');
	await expect(sites).toHaveCount(0);
	await expect(page.getByTestId('picker-status')).toHaveText('None');
	await page.getByLabel('Search scripts').fill('');
	await sites.getByRole('button', { name: 'Add BotC Scripts' }).tap();
	await expect(
		page.getByRole('table', { name: 'Scripts' }).getByRole('button', { name: /^Storm Front/ })
	).toBeVisible();
	await expect(sites).toHaveCount(0);
});

test('Search lists every source on in one table, once they have all answered', async ({
	page
}, testInfo) => {
	let answerBotc: () => void = () => {};
	const botcAnswered = new Promise<void>((resolve) => (answerBotc = resolve));
	await haveSites(page, BOTC, LISTS, NAMES);
	await answerSite(page, BOTC, async (asked) => {
		await botcAnswered;
		return botcAnswer(asked, [numbered('From The Site')]);
	});
	const json = [{ id: '_meta', name: 'Little Hamlet' }, 'barkeep', 'outlaw'];
	await answerSite(page, LISTS, () => listOf([{ name: 'Little Hamlet', json }]));
	await answerSite(page, NAMES, (_, route) => route.fulfill({ status: 503 }));
	await page.goto('/workshop/search#kind=script');
	await expect(sourcePicker(page)).toContainText('3 sources');

	// Nothing is listed while BotC Scripts is still searching.
	const status = page.getByTestId('picker-status');
	await expect(status).toHaveText('Searching BotC Scripts…');
	const table = page.getByRole('table', { name: 'Scripts' });
	await expect(table.locator('button.pick')).toHaveCount(0);
	answerBotc();
	// Then every row at once, each with its Source; a failed source is named, not waited for.
	await expect(status).toHaveText('2 scripts · Couldn’t reach Named Scripts');
	await expect(table.locator('button.pick')).toHaveCount(2);
	// Source gives way on a phone, like Chars.
	if (testInfo.project.name !== 'phone') {
		const hamlet = table.locator('tbody tr', { hasText: 'Little Hamlet' });
		await expect(hamlet.locator('[data-col="source"]')).toHaveText('Village Lists');
		const site = table.locator('tbody tr', { hasText: 'From The Site' });
		await expect(site.locator('[data-col="source"]')).toHaveText('BotC Scripts');
	}
	await noSidewaysScroll(page);
});

test('rows scrolled under the table header stay under it', async ({ page }) => {
	await manyNames(page, 17);
	await page.goto('/workshop/search#kind=script');
	await expect(page.getByTestId('picker-status')).toHaveText('17 scripts');
	// Trevor, 2026-10-18: names went over the column headers while scrolling.
	await page.locator('.data-table .scroll').evaluate((box) => (box.scrollTop = 70));
	const over = await page
		.getByRole('table', { name: 'Scripts' })
		.locator('thead')
		.evaluate(async (head) => {
			await new Promise((resolve) => requestAnimationFrame(resolve));
			const box = head.getBoundingClientRect();
			const found: string[] = [];
			for (let x = box.left + 4; x < box.right; x += 8) {
				const hit = document.elementFromPoint(x, box.top + box.height / 3);
				if (hit && !head.contains(hit)) found.push(`${hit.tagName}.${hit.className} at ${x}`);
			}
			return found;
		});
	expect(over).toEqual([]);
});

test('saving and un-saving a found script leaves its source as it was', async ({ page }) => {
	// Written with objects and old ids, as some sites write them, which saving rewrites.
	const json = [
		{ id: '_meta', name: 'Probe Script', author: 'Someone' },
		{ id: 'barkeep' },
		'bookkeeper',
		'card_reader',
		{ id: 'outlaw' }
	];
	await listsHave(page, json);
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Probe Script/ }).tap();
	// The heading and every fact above the characters (Source among them).
	const summary = async () => {
		const text = await page.getByTestId('script-details').innerText();
		return text.slice(0, text.indexOf('Characters'));
	};
	await expect(detailsName(page)).toHaveText('Probe Script');
	const before = await summary();
	expect(before).toContain('Village Lists');

	await saveToggle(page).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'true');
	await expect.poll(summary).toBe(before);
	await expect(page.getByRole('row').filter({ hasText: 'Probe Script' })).toHaveCount(1);

	await saveToggle(page).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(saveToggle(page)).toHaveAttribute('aria-pressed', 'false');
	await expect.poll(summary).toBe(before);
});

// Trevor, 2026-10-26: on a wide screen the list and details stopped well short of the bottom.
// They now reach it. A phone's list keeps its smallest height, so there the page may scroll.
async function reachesTheBottom(page: Page) {
	await page.goto('/workshop/search#kind=script');
	await expect(page.getByTestId('picker-table')).toBeVisible();
	await expect
		.poll(() =>
			page.evaluate(
				() =>
					document.documentElement.clientHeight -
					document.querySelector('main')!.getBoundingClientRect().bottom
			)
		)
		.toBeLessThan(2);
}

test('the search list reaches the bottom of the screen', async ({ page }) => {
	await reachesTheBottom(page);
});

test.describe('on a wide screen', () => {
	test.use({ viewport: { width: 1500, height: 976 }, hasTouch: false, isMobile: false });

	test('the search list and details fill the screen, with no page scroll', async ({ page }) => {
		await reachesTheBottom(page);
		const scrolls = await page.evaluate(
			() => document.documentElement.scrollHeight - document.documentElement.clientHeight
		);
		expect(scrolls).toBeLessThanOrEqual(1);
		const list = await page.getByTestId('picker-table').boundingBox();
		const details = await page.getByTestId('script-pane').boundingBox();
		expect(Math.abs(list!.y + list!.height - (details!.y + details!.height))).toBeLessThan(2);
	});
});

test.describe('beside the list', () => {
	test.use({ viewport: { width: 1500, height: 976 } });

	// Trevor, 2026-11-05: the pinned Citizens heading covered the script's name while the
	// details scrolled. It now stops under the pinned name and buttons.
	test("a pinned type heading stops under the details' pinned name", async ({ page }) => {
		const tb = ['barkeep', 'bookkeeper', 'privateeye', 'cardcounter', 'pianoplayer', 'cardreader'];
		tb.push(
			'coroner',
			'deputy',
			'telegraphoperator',
			'newlywed',
			'gunfighter',
			'sheriff',
			'saloonowner'
		);
		const json = [{ id: '_meta', name: 'Long Citizens', author: 'Someone' }, ...tb, 'outlaw'];
		await listsHave(page, json);
		await page.goto('/workshop/search#kind=script');
		await page.getByRole('button', { name: /^Long Citizens/ }).click();
		const band = page
			.getByTestId('script-sheet')
			.getByRole('button', { name: 'Citizens', exact: true });
		await expect(band).toBeVisible();
		await page
			.getByTestId('script-pane')
			.locator('[data-own-scroll]')
			.evaluate((scroller) => (scroller.scrollTop = 800));
		const top = page.getByTestId('script-details-top');
		await expect
			.poll(async () => {
				const head = (await top.boundingBox())!;
				return (await band.boundingBox())!.y - (head.y + head.height);
			})
			.toBeGreaterThanOrEqual(-1);
	});
});
