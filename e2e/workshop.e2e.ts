import { FIRST_GAME } from '../src/lib/core/data/games/first-game.ts';
import { NIGHT_SNOW } from './backgrounds.ts';
import { itemAction } from './library-actions.ts';
import { readFileSync } from 'node:fs';
import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type TestInfo
} from '@playwright/test';
import { sayNoAi } from './publish-dialog.ts';
import { openManage } from './tabs.ts';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { FIRST_VERSION } from '../src/lib/core/workshop/workshop-version.ts';
import { encodeSharedScript, sharedRefHash } from '../src/lib/features/scripts/share.ts';
import { listedAdmin, signIn } from './admin.ts';
import { signedIn } from './friends.ts';
import { fakeUpdates, type FakeWindow } from './fake-updates.ts';
import { signInWithCode } from './sign-in.ts';
import { OLIVE, oliveFrame } from './laurels.ts';
import { openTheme, saveTheme } from './theme.ts';
import { addGameFiles } from './game-files.ts';
import { chooseGame, pickOption, openGameTab } from './new-game.ts';
import { goTo, mainGame, menuButton, openSettingsDialog, partsOf } from './shell.ts';
import { sortBy } from './tables.ts';
import { answerSite, BOTC, botcAnswer, sitesInWorkshop } from './script-sites.ts';
import { closeMoreFilters, moreFilters, searchWorkshop } from './page-actions.ts';

/** Version n.0's number: each publish here is for everyone unless it says otherwise. */
const V = (n: number) => n * FIRST_VERSION;

// The Workshop's server (Trevor, 2026-12-17: "like steam workshop"): publishing, versions,
// downloads, favourites and what an item needs, through the same routes the app calls.

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC';

function origin(page: Page): string {
	return new URL(page.url()).origin;
}

async function post(page: Page, path: string, data: Record<string, unknown> = {}) {
	// A publish carries its checksum and what it says about AI, as the app sends them, unless the
	// test gives its own.
	if (path === '/api/workshop/publish' && !('checksum' in data)) {
		data = { ...data, checksum: await workshopChecksum(data.file, data.tests) };
	}
	if (path === '/api/workshop/publish') data = { ai: [], ...data };
	const response = await page.request.post(path, { data, headers: { Origin: origin(page) } });
	return { status: response.status(), body: await response.json() };
}

async function get(page: Page, path: string) {
	const response = await page.request.get(path);
	return { status: response.status(), body: await response.json() };
}

/**
 * Keeps every downloaded item at its version, so none updates on its own when the app next
 * starts (Latest does, 2026-12-19) before a test taps Update itself.
 */
async function keepDownloads(page: Page) {
	await page.evaluate(() => {
		const key = 'grim-games:workshop:downloads:v1';
		const downloads = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, object>;
		for (const id of Object.keys(downloads)) downloads[id] = { ...downloads[id], kept: true };
		localStorage.setItem(key, JSON.stringify(downloads));
	});
}

const game = {
	kind: 'game',
	name: 'Hidden Wolves',
	about: 'Werewolf where the wolves never learn each other.',
	tags: ['Hidden roles'],
	notes: 'First version.',
	access: 'everyone',
	needs: [],
	// A game file sets its game's parts; the server reads it as the app does (security review W5).
	file: {
		id: 'hidden-wolves',
		name: 'Hidden Wolves',
		game: { day: { kind: 'majority', votes: 'together' } }
	}
};

const rule = (needs: string[], gameId: string) => ({
	kind: 'special-rule',
	name: 'Silent Wolves',
	about: 'Wolves may not speak on the first day.',
	game: gameId,
	players: { min: 7, max: 15 },
	tags: ['Chaotic'],
	notes: 'First version.',
	access: 'everyone',
	needs,
	file: {
		kind: 'special-rule',
		format: 2,
		id: 'silent-wolves',
		name: 'Silent Wolves',
		// Its file names a game the app plays: a rule is read as one before it is published,
		// and Workshop games aren't played yet. The item still lists it under its Workshop game.
		games: [{ id: 'wildheart-last-orders', version: 1 }],
		sources: [],
		setup: { text: ['Wolves may not speak on the first day.'] }
	}
});

test('an author publishes, others download and favourite, needs come along', async ({
	browser
}) => {
	const author = await signedIn(browser, 'smith');
	const player = await signedIn(browser, 'reader');

	const published = await post(author.page, '/api/workshop/publish', game);
	expect(published.body).toMatchObject({ ok: true, version: V(1) });
	const gameId: string = published.body.id;

	const mode = await post(author.page, '/api/workshop/publish', rule([gameId], gameId));
	expect(mode.body.ok).toBe(true);
	const ruleId: string = mode.body.id;

	// A new version keeps the item and its id, with the new notes on top. It may carry its own
	// tests beside its file (M100).
	const tests = { tests: [{ name: 'Wolves stay silent on Day 1', checks: [] }] };
	const next = await post(author.page, '/api/workshop/publish', {
		...rule([gameId], gameId),
		id: ruleId,
		notes: 'Wolves may whisper at night.',
		tests
	});
	expect(next.body).toEqual({ ok: true, id: ruleId, version: V(2) });

	// What arrives must match the checksum it was sent with.
	const altered = await post(author.page, '/api/workshop/publish', {
		...rule([gameId], gameId),
		checksum: await workshopChecksum({ id: 'something-else' })
	});
	expect(altered.status).toBe(400);

	// Someone else can't publish over it.
	const taken = await post(player.page, '/api/workshop/publish', {
		...rule([], gameId),
		id: ruleId
	});
	expect(taken.body).toEqual({ ok: false, reason: 'not-yours' });

	const list = await get(player.page, '/api/workshop/items');
	const listed = list.body.items.find((item: { id: string }) => item.id === ruleId);
	expect(listed).toMatchObject({ name: 'Silent Wolves', author: author.username, version: V(2) });

	const page = await get(player.page, `/api/workshop/items/${ruleId}`);
	expect(page.body.versions.map((v: { notes: string }) => v.notes)).toEqual([
		'Wolves may whisper at night.',
		'First version.'
	]);
	expect(page.body.needs.map((n: { id: string }) => n.id)).toEqual([gameId]);
	expect(page.body).toMatchObject({ favourite: false, people: [] });
	expect(page.body).not.toHaveProperty('role');

	const download = await post(player.page, `/api/workshop/items/${ruleId}/download`);
	expect(download.body).toMatchObject({ id: ruleId, version: V(2), file: { id: 'silent-wolves' } });
	expect(download.body.tests).toEqual(tests);
	// Every download carries the checksum taken when it was published.
	expect(download.body.checksum).toBe(await workshopChecksum(download.body.file, tests));
	expect(page.body.versions[0].checksum).toBe(download.body.checksum);
	// An item published without tests downloads with none.
	expect((await get(player.page, `/api/workshop/items/${gameId}/file`)).body).not.toHaveProperty(
		'tests'
	);

	const favourite = await post(player.page, `/api/workshop/items/${ruleId}/favourite`, {
		on: true
	});
	expect(favourite.body).toEqual({ favourite: true, favourites: 1 });
	// Favouriting twice still counts once.
	await post(player.page, `/api/workshop/items/${ruleId}/favourite`, { on: true });

	const after = await get(player.page, `/api/workshop/items/${ruleId}`);
	expect(after.body.item).toMatchObject({ downloads: 1, favourites: 1 });
	expect(after.body.favourite).toBe(true);
	expect((await get(player.page, '/api/workshop/mine')).body.favourites).toEqual([ruleId]);

	// Only its author can take it down; then it is gone for everyone.
	expect((await post(player.page, `/api/workshop/items/${ruleId}/remove`)).status).toBe(404);
	expect((await post(author.page, `/api/workshop/items/${ruleId}/remove`)).body).toEqual({
		ok: true
	});
	expect((await get(player.page, `/api/workshop/items/${ruleId}`)).status).toBe(404);
});

test('publishing needs an account, and changes must come from the app', async ({ page }) => {
	await page.goto('/');
	const signedOut = await post(page, '/api/workshop/publish', game);
	expect(signedOut.status).toBe(401);
	const elsewhere = await page.request.post('/api/workshop/publish', {
		data: game,
		headers: { Origin: 'https://example.com' }
	});
	expect(elsewhere.status()).toBe(403);
});

const quietRule = (id: string, name: string, needs: string[]) => ({
	kind: 'special-rule',
	name,
	about: 'No talking at night.',
	game: 'wildheart-last-orders',
	tags: ['Beginner friendly'],
	notes: 'First version.',
	access: 'everyone',
	needs,
	file: {
		kind: 'special-rule',
		format: 2,
		id,
		name,
		games: [{ id: 'wildheart-last-orders', version: 1 }],
		sources: [],
		setup: { text: ['No talking at night.'] }
	}
});

test("an item's page downloads it with what it needs, and keeps favourites", async ({
	browser
}) => {
	const author = await signedIn(browser, 'maker');
	const base = await post(
		author.page,
		'/api/workshop/publish',
		quietRule('base-rule', 'Base Rule', [])
	);
	const top = await post(
		author.page,
		'/api/workshop/publish',
		quietRule('top-rule', 'Top Rule', [base.body.id])
	);

	const { page } = await signedIn(browser, 'fan');
	await page.goto(`/workshop/${top.body.id}`);
	await expect(page.getByRole('heading', { name: 'Top Rule' })).toBeVisible();
	await expect(page.getByTestId('workshop-version')).toHaveText('1.0');
	const needs = page.getByTestId('workshop-needs');
	await expect(needs.getByRole('link', { name: /^Base Rule/ })).toBeVisible();
	await expect(needs).toContainText('Added with it');

	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await expect(needs).toContainText('In your Library');
	await expect(page.getByTestId('workshop-downloads')).toHaveText('1');

	const favourite = page.getByRole('button', { name: 'Favourite', exact: true });
	await favourite.tap();
	await expect(page.getByRole('button', { name: 'Remove from favourites' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByTestId('workshop-favourites')).toHaveText('1 favourite');

	// Both rules are in the Library now.
	await page.goto('/library');
	await expect(page.getByText('Top Rule', { exact: true }).first()).toBeVisible();
	await expect(page.getByText('Base Rule', { exact: true }).first()).toBeVisible();
});

test('a download that does not match its checksum is never added', async ({ browser }) => {
	const author = await signedIn(browser, 'summer');
	const item = await post(
		author.page,
		'/api/workshop/publish',
		quietRule('summed-rule', 'Summed Rule', [])
	);
	const { page } = await signedIn(browser, 'checker');
	await page.goto(`/workshop/${item.body.id}`);
	// The checksum is the app's to check: its versions don't show it.
	const sum = (await workshopChecksum(quietRule('summed-rule', 'Summed Rule', []).file)).slice(7);
	await openTab(page, 'Versions');
	await expect(page.getByTestId('workshop-versions')).toContainText('Latest');
	await expect(page.getByTestId('workshop-versions')).not.toContainText(sum);

	// A file changed on the way is refused, and the Library stays as it was.
	await page.route('**/download', async (route) => {
		const response = await route.fetch();
		const body = await response.json();
		await route.fulfill({ response, json: { ...body, file: { ...body.file, name: 'Changed' } } });
	});
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByText('The download was damaged', { exact: false })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Add to Library' })).toBeVisible();

	await page.unroute('**/download');
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
});

test('publishing from the Library, then a new version of the same item', async ({ browser }) => {
	const { page, username } = await signedIn(browser, 'author');
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'quiet-night.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(quietRule('quiet-night', 'Quiet Night', []).file))
	});
	const opened = page
		.getByRole('dialog', { name: 'Quiet Night' })
		.or(page.getByRole('region', { name: 'Quiet Night' }));
	await expect(opened).toBeVisible();

	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	let publish = page.getByRole('dialog', { name: 'Publish Quiet Night' });
	await publish.getByRole('button', { name: 'Beginner friendly' }).tap();
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();

	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemUrl = page.url();
	await expect(page.getByRole('heading', { name: 'Quiet Night' })).toBeVisible();
	await expect(page.getByTestId('workshop-version')).toHaveText('1.0');
	await expect(page.getByRole('link', { name: username })).toBeVisible();

	// Publish again from the same Library item: a new version of it, not a second item.
	await page.goto('/library');
	await page
		.getByRole('button', { name: /^Quiet Night/ })
		.first()
		.tap();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	publish = page.getByRole('dialog', { name: 'Publish a new version of Quiet Night' });
	// Its number says who needs the update (Trevor, 2026-12-24), everyone until told otherwise.
	await expect(publish).toContainText('Version 2.0 (was 1.0)');
	const who = publish.getByTestId('publish-update');
	await who.getByText('Nobody, it’s a fix').tap();
	await expect(publish).toContainText('Version 1.0.1 (was 1.0)');
	await who.getByText('Only the Storyteller').tap();
	await expect(publish).toContainText('Version 1.1 (was 1.0)');
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('Whispers allowed.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(itemUrl);
	await expect(page.getByTestId('workshop-version')).toHaveText('1.1');
	await openTab(page, 'Versions');
	await expect(page.getByTestId('workshop-versions')).toContainText('Whispers allowed.');
	await expect(page.getByTestId('workshop-versions')).toContainText('Only the Storyteller updates');
});

// Trevor, 2026-12-27: two people who start from the same version don't lose each other's changes.
test('publishing over a version newer than the one you started from asks first', async ({
	browser
}) => {
	const { page, username } = await signedIn(browser, 'over');
	const rule = quietRule('quiet-dawn', 'Quiet Dawn', []);
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'quiet-dawn.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(rule.file))
	});
	const opened = page
		.getByRole('dialog', { name: 'Quiet Dawn' })
		.or(page.getByRole('region', { name: 'Quiet Dawn' }));
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	let publish = page.getByRole('dialog', { name: 'Publish Quiet Dawn' });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const id = page.url().split('/').pop();

	// Another device publishes 2.0, which this one's copy knows nothing of.
	const other = await post(page, '/api/workshop/publish', { ...rule, id, over: V(1) });
	expect(other.body).toMatchObject({ ok: true, version: V(2) });

	await page.goto('/library');
	await page
		.getByRole('button', { name: /^Quiet Dawn/ })
		.first()
		.tap();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	publish = page.getByRole('dialog', { name: 'Publish a new version of Quiet Dawn' });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('Mine.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	const asks = page.getByRole('alertdialog', {
		name: `${username} published 2.0 after you started`
	});
	await asks.getByRole('button', { name: 'See changes' }).tap();
	const compare = page.getByRole('dialog', { name: 'Compare versions' });
	await expect(compare).toContainText('Version 2.0');
	await expect(compare).toContainText('Your file');
	await compare.getByRole('button', { name: 'Close' }).tap();
	await asks.getByRole('button', { name: 'Cancel' }).tap();
	// Nothing went up, and what was typed is still there.
	await expect(publish.getByLabel('Updates', { exact: true })).toHaveValue('Mine.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await asks.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(new RegExp(`/workshop/${id}$`));
	await expect(page.getByTestId('workshop-version')).toHaveText('3.0');
});

// Search opens on the Workshop (Trevor, 2026-12-17, layout A), narrowed by Kind, Game and Tags;
// Kind Scripts is the script search Search always had.
test('Search lists the Workshop, narrowed by kind, game and tags', async ({ browser }) => {
	// 12 s on its own, and past 30 on a busy runner.
	test.slow();
	const author = await signedIn(browser, 'lister');
	// Words of their own, so items other tests published never match.
	const mark = `Qx${Date.now().toString(36)}`;
	const wolves = await post(author.page, '/api/workshop/publish', {
		...game,
		name: `${mark} Wolves`
	});
	const rule = await post(author.page, '/api/workshop/publish', {
		...quietRule('lister-rule', `${mark} Hush`, []),
		game: wolves.body.id,
		tags: ['Chaotic']
	});
	expect(rule.body.ok).toBe(true);
	const calm = await post(author.page, '/api/workshop/publish', {
		...quietRule('lister-calm', `${mark} Calm`, []),
		game: wolves.body.id
	});
	expect(calm.body.ok).toBe(true);
	// Kind Scripts lists it: with nothing to list, Search offers the script sites instead.
	const script = await post(author.page, '/api/workshop/publish', {
		kind: 'script',
		name: `${mark} Harvest`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: [{ id: '_meta', name: `${mark} Harvest`, author: 'lister' }, 'barkeep', 'outlaw']
	});
	expect(script.body.ok).toBe(true);

	const { page } = await signedIn(browser, 'browser');
	await page.goto('/workshop/search');
	const table = page.getByTestId('workshop-table');
	await searchWorkshop(page, mark);
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Wolves`) })).toBeVisible();
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Hush`) })).toBeVisible();
	// Sources is the Scripts kind's filter; the Workshop's own filters take its place.
	await expect(page.getByRole('button', { name: /^Sources/ })).toHaveCount(0);

	await pickOption(page, page.getByRole('combobox', { name: 'Kind' }), 'Special rules');
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Wolves`) })).toHaveCount(0);
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Hush`) })).toBeVisible();

	// A Workshop game is a game to choose, and its rules are found under it.
	await page.getByRole('combobox', { name: 'Game' }).tap();
	await page.getByRole('option', { name: `${mark} Wolves`, exact: true }).tap();
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Hush`) })).toBeVisible();

	// Tags offers only the special rules' own tags that items carry: never a game's or a script's.
	await (await moreFilters(page)).getByRole('combobox', { name: 'Tags' }).tap();
	await expect(page.getByRole('option', { name: 'Chaotic', exact: true })).toBeVisible();
	await expect(page.getByRole('option', { name: 'Hidden roles', exact: true })).toHaveCount(0);
	await expect(page.getByRole('option', { name: 'Teensy', exact: true })).toHaveCount(0);
	await page.getByRole('option', { name: 'Beginner friendly', exact: true }).tap();
	await page.keyboard.press('Escape');
	await closeMoreFilters(page);
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Calm`) })).toBeVisible();
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Hush`) })).toHaveCount(0);

	// The Kind is remembered, and Scripts brings back the script search with its sources.
	await page.reload();
	await expect(page.getByRole('combobox', { name: 'Kind' })).toContainText('Special rules');
	await searchWorkshop(page, mark);
	await table
		.getByRole('link', { name: new RegExp(`^${mark} Hush`) })
		.first()
		.tap();
	await expect(page).toHaveURL(new RegExp(`/workshop/${rule.body.id}$`));
	await expect(page.getByRole('heading', { name: `${mark} Hush` })).toBeVisible();

	await page.goto('/workshop/search');
	await pickOption(page, page.getByRole('combobox', { name: 'Kind' }), 'Scripts');
	await expect(page.getByRole('button', { name: /^Sources/ })).toBeEnabled();
	await expect(page.getByRole('table', { name: 'Scripts' })).toBeVisible();
	await expect(page.getByRole('combobox', { name: 'Game' })).toBeDisabled();
});

// Each kind's own filters (Trevor, 2026-12-17): Characters by type, in each game's own words;
// a Character Collection downloads with its own characters.
test('Characters filter by type, and a collection downloads with its characters', async ({
	browser
}) => {
	const author = await signedIn(browser, 'packer');
	const mark = `Qy${Date.now().toString(36)}`;
	const character = (id: string, name: string, team: string) => ({
		kind: 'character',
		name,
		about: '',
		game: FIRST_GAME.item,
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: { id, name, team, ability: 'Each night, learn something.' }
	});
	await post(
		author.page,
		'/api/workshop/publish',
		character('lampwick', `${mark} Lamp`, 'townsfolk')
	);
	await post(author.page, '/api/workshop/publish', character('gloom', `${mark} Gloom`, 'demon'));
	const pack = await post(author.page, '/api/workshop/publish', {
		kind: 'collection',
		name: `${mark} Pack`,
		about: '',
		game: FIRST_GAME.item,
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: 'pack',
			name: `${mark} Pack`,
			characters: [
				'outlaw',
				{ id: 'wickling', name: `${mark} Wick`, team: 'outsider', ability: 'x' }
			]
		}
	});
	expect(pack.body.ok).toBe(true);

	const { page } = await signedIn(browser, 'sorter');
	await page.goto('/workshop/search');
	const table = page.getByTestId('workshop-table');
	await searchWorkshop(page, mark);
	await expect(
		table.getByRole('link', { name: new RegExp(`^${mark} Pack.*2 characters`) })
	).toBeVisible();
	const type = (await moreFilters(page)).getByRole('combobox', { name: 'Type' });
	await expect(type).toBeDisabled();
	await closeMoreFilters(page);

	// The table redraws as the search fills, and a tap meanwhile can miss the drop-down: pickOption
	// opens it again until the pick shows.
	await pickOption(page, page.getByRole('combobox', { name: 'Kind' }), 'Characters');
	await moreFilters(page);
	await type.tap();
	await page.getByRole('option', { name: 'Beasts', exact: true }).first().tap();
	await page.keyboard.press('Escape');
	await closeMoreFilters(page);
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Gloom`) })).toBeVisible();
	await expect(table.getByRole('link', { name: new RegExp(`^${mark} Lamp`) })).toHaveCount(0);

	await page.goto(`/workshop/${pack.body.id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.goto('/library');
	await expect(page.getByText(`${mark} Pack`, { exact: true }).first()).toBeVisible();
	await expect(page.getByText(`${mark} Wick`, { exact: true }).first()).toBeVisible();
});

// Kind Scripts lists the Workshop's scripts beside the sites' (Trevor, 2026-12-17), each loaded
// when opened, without counting as a download.
test("the Workshop's scripts are a source under Kind Scripts", async ({ browser }) => {
	const author = await signedIn(browser, 'scribe');
	const mark = `Qz${Date.now().toString(36)}`;
	const published = await post(author.page, '/api/workshop/publish', {
		kind: 'script',
		name: `${mark} Harvest`,
		about: '',
		game: 'wildheart-last-orders',
		tags: ['Teensy'],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: [{ id: '_meta', name: `${mark} Harvest`, author: 'scribe' }, 'barkeep', 'outlaw']
	});
	expect(published.body.ok).toBe(true);

	const { page } = await signedIn(browser, 'reader');
	await page.evaluate(() => {
		localStorage.setItem('grim-games:scripts:sources', JSON.stringify(['workshop']));
	});
	await page.goto('/workshop/search#kind=script');
	await searchWorkshop(page, mark);
	await page
		.getByRole('table', { name: 'Scripts' })
		.getByRole('button', { name: new RegExp(`^${mark} Harvest`) })
		.first()
		.tap();
	await expect(page.getByTestId('script-pane')).toContainText('Barkeep');
	const item = await get(page, `/api/workshop/items/${published.body.id}`);
	expect(item.body.item.downloads).toBe(0);
});

// Art packs are a Workshop kind too (Trevor, 2026-12-17: art packs loaded "from the workshop").
test('an art pack is published from the Library and downloaded into another Library', async ({
	browser
}) => {
	const author = await signedIn(browser, 'lawyer');
	const name = `Inked ${Date.now().toString(36)}`;
	const pack = {
		kind: 'art-pack',
		format: 1,
		id: `inked-${Date.now().toString(36)}`,
		name,
		// A Workshop pack holds its pictures (security review W2): a real 3 by 2 PNG.
		pictures: { imp: { evil: PNG }, chef: { default: PNG } }
	};
	await author.page.goto('/library');
	await author.page.getByLabel('Script file').setInputFiles({
		name: 'inked.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(pack))
	});
	const opened = author.page
		.getByRole('dialog', { name })
		.or(author.page.getByRole('region', { name }));
	await expect(opened).toBeVisible();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = author.page.getByRole('dialog', { name: `Publish ${name}` });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemUrl = new URL(author.page.url()).pathname;

	const { page } = await signedIn(browser, 'painter');
	await page.goto('/workshop/search');
	// Kind first: the table redraws as the search fills, and a tap meanwhile can miss the drop-down.
	await pickOption(page, page.getByRole('combobox', { name: 'Kind' }), 'Art packs');
	await searchWorkshop(page, name);
	await expect(
		page
			.getByTestId('workshop-table')
			.getByRole('link', { name: new RegExp(`^${name}.*2 characters`) })
	).toBeVisible();

	await page.goto(itemUrl);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.goto('/library');
	const row = page
		.getByTestId('library-table')
		.getByRole('button', { name: new RegExp(`^${name}`) });
	await expect(row).toHaveAttribute('data-kind', 'art');
});

// Achievements are their own Workshop kind (Trevor, 2026-12-18), listing each achievement on
// the item's page with how it is earned.
test('an achievements set is published, lists its achievements and downloads', async ({
	browser
}) => {
	const author = await signedIn(browser, 'medals');
	const stamp = Date.now().toString(36);
	const name = `Firsts ${stamp}`;
	const set = {
		kind: 'achievements',
		format: 1,
		id: `firsts-${stamp}`,
		name,
		game: 'wildheart-last-orders',
		achievements: [
			{ id: 'outlaw', name: 'Outlaw', check: { kind: 'playedAs', character: 'outlaw' } },
			{ id: 'win', name: 'Good wins', check: { kind: 'playedTeam', team: 'good', won: true } }
		]
	};
	await author.page.goto('/library');
	await author.page.getByLabel('Script file').setInputFiles({
		name: 'firsts.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(set))
	});
	const opened = author.page
		.getByRole('dialog', { name })
		.or(author.page.getByRole('region', { name }));
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = author.page.getByRole('dialog', { name: `Publish ${name}` });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemUrl = new URL(author.page.url()).pathname;

	const { page } = await signedIn(browser, 'collector');
	await page.goto(itemUrl);
	const listed = page.getByTestId('achievement');
	await expect(listed).toHaveCount(2);
	await expect(listed.nth(1)).toContainText(/Win a game on the good team/i);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.goto('/library');
	const row = page
		.getByTestId('library-table')
		.getByRole('button', { name: new RegExp(`^${name}`) });
	await expect(row).toHaveAttribute('data-kind', 'achievements');
});

// Laurels are Workshop items (Trevor, 2026-12-18: "Laurels should be moved to workshop"),
// tried on round your own avatar on their page before they are worn.
test('a laurel is published, tried on its page and worn', async ({ browser }) => {
	const author = await signedIn(browser, 'wreaths');
	const stamp = Date.now().toString(36);
	const name = `Olive ${stamp}`;
	await author.page.goto('/library');
	await author.page.getByLabel('Script file').setInputFiles({
		name: 'olive.laurel.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify({ ...OLIVE, id: `olive-${stamp}`, name }))
	});
	const opened = author.page
		.getByRole('dialog', { name })
		.or(author.page.getByRole('region', { name }));
	await expect(opened.getByTestId('laurel-seat').locator('svg[data-frame]')).toBeAttached();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = author.page.getByRole('dialog', { name: `Publish ${name}` });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemUrl = new URL(author.page.url()).pathname;

	const { page } = await signedIn(browser, 'wearer');
	await page.goto(itemUrl);
	const preview = page.getByTestId('laurel-preview');
	const seat = preview.getByTestId('laurel-seat');
	await expect(seat.locator(`svg[data-frame="${oliveFrame('gold')}"]`)).toBeAttached();
	// Its colour, tried here, goes with it.
	await preview.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Red' }).tap();
	await expect(seat.locator(`svg[data-frame="${oliveFrame('demon')}"]`)).toBeAttached();
	await page.getByRole('button', { name: 'Use as your laurel' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await expect
		.poll(() =>
			page.evaluate(
				() => JSON.parse(localStorage.getItem('grim-games:player-settings:v1') ?? '{}').frame
			)
		)
		.toBe(oliveFrame('demon'));
});

// Laurel motions are Workshop items (Trevor, 2026-12-24): added as a file, published, then used
// on someone else's laurel.
test('a laurel motion is published and used on another player’s laurel', async ({ browser }) => {
	const author = await signedIn(browser, 'mover');
	const stamp = Date.now().toString(36);
	const name = `Slow turn ${stamp}`;
	await author.page.goto('/library');
	await author.page.getByLabel('Script file').setInputFiles({
		name: 'slow-turn.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify({
				kind: 'laurel-motion',
				format: 1,
				id: `slow-turn-${stamp}`,
				name,
				motion: { move: 'turn', seconds: 60, reverse: true }
			})
		)
	});
	const opened = author.page
		.getByRole('dialog', { name })
		.or(author.page.getByRole('region', { name }));
	await expect(opened.getByTestId('laurel-seat').locator('[data-move="turn"]')).toBeAttached();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = author.page.getByRole('dialog', { name: `Publish ${name}` });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);

	const { page } = await signedIn(browser, 'wearer');
	await page.goto(new URL(author.page.url()).pathname);
	await expect(page.getByTestId('laurel-seat').locator('[data-move="turn"]')).toBeAttached();
	await page.getByRole('button', { name: 'Use on your laurel' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	// They wore no laurel, so it moves the app's first ring.
	await expect
		.poll(() =>
			page.evaluate(
				() => JSON.parse(localStorage.getItem('grim-games:player-settings:v1') ?? '{}').frame
			)
		)
		.toMatch(/^ring-\w+~m_turn_60_r___$/);
});

// Themes are Workshop items (Trevor, 2026-12-22, who picked "Themes first, styles later"): made
// from a person's own colours in Settings, then anyone's to use.
test('own colours are saved as a theme, published and used by someone else', async ({
	browser
}) => {
	const author = await signedIn(browser, 'painter');
	const name = `Harbour ${Date.now().toString(36)}`;
	const accent = '#7fd1c4';
	await saveTheme(author.page, name, { group: 'Accents and buttons', name: 'Accent', to: accent });
	const settings = author.page.getByRole('dialog', { name: 'Settings' });
	// It is the theme in use, and its colours are no longer changes of the person's own.
	await expect(settings.getByRole('radio', { name })).toBeChecked();
	await expect(settings.getByRole('button', { name: 'Save theme' })).toBeDisabled();

	await author.page.goto('/library');
	const row = author.page
		.getByTestId('library-table')
		.getByRole('button', { name: new RegExp(`^${name}`) });
	await expect(row).toHaveAttribute('data-kind', 'theme');
	await row.tap();
	const opened = author.page
		.getByRole('dialog', { name })
		.or(author.page.getByRole('region', { name }));
	await expect(opened.getByTestId('theme-preview')).toBeVisible();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = author.page.getByRole('dialog', { name: `Publish ${name}` });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemUrl = new URL(author.page.url()).pathname;

	const { page } = await signedIn(browser, 'visitor');
	await page.goto(itemUrl);
	await expect(page.getByTestId('theme-preview')).toBeVisible();
	const shown = () =>
		page.evaluate(() => document.documentElement.style.getPropertyValue('--accent').trim());
	expect(await shown()).not.toBe(accent);
	await page.getByRole('button', { name: 'Use as your theme' }).tap();
	await expect.poll(shown).toBe(accent);
	await page.reload();
	await expect.poll(shown).toBe(accent);
});

// The app has a dark theme and a light one; the rest are the Workshop's (Trevor, 2026-12-26).
test('Settings finds more themes in the Workshop', async ({ page }) => {
	await page.goto('/play');
	const settings = await openSettingsDialog(page);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Theme', exact: true })
		.tap();
	await expect(settings.getByRole('radio', { name: 'Daylight' })).toBeVisible();
	await settings.getByRole('button', { name: 'Find in Workshop' }).tap();
	await expect(page).toHaveURL(/\/workshop\/search#kind=theme$/);
});

// The app keeps one recording for the night and one for the day; the rest are sound packs.
test('Settings finds more sounds in the Workshop', async ({ page }) => {
	await page.goto('/play');
	const settings = await openSettingsDialog(page);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Sound', exact: true })
		.tap();
	await settings.getByTestId('sound-packs').getByRole('button', { name: 'Find in Workshop' }).tap();
	await expect(page).toHaveURL(/\/workshop\/search#kind=sound-pack$/);
});

// A download keeps its version until Update, which shows what changed first and replaces the
// Library's copy (Trevor, 2026-12-17, from Tabletop Simulator's Workshop).
test('Update shows what is new, then replaces the copy in the Library', async ({ browser }) => {
	const author = await signedIn(browser, 'versioner');
	const first = await post(
		author.page,
		'/api/workshop/publish',
		quietRule('steady-rule', 'Steady Rule', [])
	);
	const { page } = await signedIn(browser, 'keeper');
	await page.goto(`/workshop/${first.body.id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await keepDownloads(page);

	await post(author.page, '/api/workshop/publish', {
		...quietRule('steady-rule', 'Steady Rule', []),
		id: first.body.id,
		notes: 'Whispers allowed at dawn.'
	});
	await page.reload();
	await page.getByRole('button', { name: 'Update to version 2.0' }).tap();
	const dialog = page.getByRole('alertdialog', { name: 'Update Steady Rule?' });
	await expect(dialog.getByTestId('workshop-whats-new')).toContainText('Whispers allowed at dawn.');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	await page.goto('/library');
	await expect(page.getByText('Steady Rule', { exact: true })).toHaveCount(1);
});

// Backgrounds (Trevor, 2026-12-18: "allow animations and backgrounds for games to be workshop
// items"; "if a background is customizable, then we should profer those controls in the store
// as well"): its layers, tried and changed on its page.
test('a background is tried on its page, then used on the board from the Library', async ({
	browser
}) => {
	const author = await signedIn(browser, 'painter');
	const mark = `${Date.now() % 100000}`;
	const published = await post(author.page, '/api/workshop/publish', {
		kind: 'background',
		name: `Ember Hearth ${mark}`,
		about: 'A low fire.',
		tags: ['Moving', 'Calm'],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: 'ember-hearth',
			name: `Ember Hearth ${mark}`,
			scene: NIGHT_SNOW.scene
		}
	});
	expect(published.body.ok).toBe(true);

	const { page } = await signedIn(browser, 'decorator');
	await page.goto(`/workshop/${published.body.id}`);
	await expect(page.getByTestId('background-preview')).toBeVisible();
	// Its layers, as Customise shows them, change the preview before it is added.
	const preview = page.getByTestId('background-preview').getByTestId('preview-background');
	await expect(preview).toHaveAttribute('data-layers', '2');
	await page.getByRole('button', { name: `Customise Ember Hearth ${mark}` }).tap();
	const editor = page.getByRole('dialog', { name: `Customise Ember Hearth ${mark}` });
	await editor.getByRole('button', { name: 'Add a layer' }).tap();
	await page.getByRole('menuitem', { name: 'Glow' }).tap();
	await editor.getByRole('button', { name: 'Confirm' }).tap();
	await expect(editor).toBeHidden();
	await expect(preview).toHaveAttribute('data-layers', '3');

	await page.getByRole('button', { name: 'Use on the board' }).tap();
	await expect(
		page.getByText('This is now the background of every game you haven’t set one for')
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	await openTheme(page, 'Background');
	const tile = page.getByRole('button', { name: `Ember Hearth ${mark}`, exact: true });
	await expect(tile).toHaveAttribute('aria-pressed', 'true');
});

// Reports and takedowns (Trevor, 2026-12-18: "allow reporting on each workshop item"; "To delete
// a workshop item, have people type out the name of the item").
test('anyone reports an item, an admin hides it, its author takes it down by typing its name', async ({
	browser
}, testInfo) => {
	// Three people sign in: 14 s on its own, and past 30 on a busy runner.
	test.slow();
	const author = await signedIn(browser, 'reported');
	const name = `Loud Wolves ${Date.now() % 100000}`;
	const published = await post(author.page, '/api/workshop/publish', { ...game, name });
	expect(published.body.ok).toBe(true);
	const id: string = published.body.id;
	const itemPage = `/workshop/${id}`;

	// A player reports it from its page: the form opens as a Workshop item report, named for it.
	const { page } = await signedIn(browser, 'reporter');
	await page.goto(itemPage);
	await page.getByRole('button', { name: 'Report this item' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	await expect(form.getByRole('combobox', { name: 'Kind' })).toHaveText(/Workshop item/);
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue(`${name}: `);
	await form.getByRole('textbox', { name: 'Title' }).fill(`${name}: rude about text`);
	await form.getByRole('textbox', { name: 'Description' }).fill('The About is rude.');
	await form.getByRole('combobox', { name: 'What is wrong' }).tap();
	await page.getByRole('option', { name: 'Harassment, threats or hate' }).tap();
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();

	// Nobody but an admin may hide it.
	expect((await post(page, `/api/workshop/items/${id}/hide`, { hidden: true })).status).toBe(404);

	// An admin hides it from its page.
	const adminContext = await browser.newContext(testInfo.project.use);
	const admin = await adminContext.newPage();
	await signIn(admin, listedAdmin(testInfo, 6));
	await admin.goto(itemPage);
	await openManage(admin);
	await admin.getByTestId('workshop-manage').getByRole('button', { name: 'Hide' }).tap();
	await expect(admin.getByTestId('workshop-hidden')).toBeVisible();

	// Hidden: gone from Search and from everyone but its author and the admins.
	const listed = await get(page, '/api/workshop/items');
	expect(listed.body.items.map((i: { id: string }) => i.id)).not.toContain(id);
	expect((await get(page, `/api/workshop/items/${id}`)).status).toBe(404);
	expect((await post(page, `/api/workshop/items/${id}/download`)).status).toBe(404);
	await author.page.goto(itemPage);
	await expect(author.page.getByTestId('workshop-hidden')).toBeVisible();
	await expect(author.page.getByRole('button', { name: 'Add to Library' })).toBeDisabled();

	// Shown again, then its author takes it down: Confirm waits for its name.
	await admin.getByTestId('workshop-manage').getByRole('button', { name: 'Show again' }).tap();
	await expect(admin.getByTestId('workshop-hidden')).toHaveCount(0);
	expect((await get(page, `/api/workshop/items/${id}`)).status).toBe(200);

	// Taking it down is under Manage, which nobody else has (Trevor, 2026-12-25).
	await page.goto(itemPage);
	await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Manage', exact: true })).toHaveCount(0);
	await author.page.reload();
	await expect(author.page.getByRole('tab', { name: 'Overview' })).toBeVisible();
	await expect(author.page.getByRole('button', { name: `Take down ${name}` })).toHaveCount(0);
	await openManage(author.page);
	await author.page.getByRole('button', { name: `Take down ${name}` }).tap();
	const confirm = author.page.getByRole('alertdialog', { name: `Take down ${name}?` });
	await expect(confirm.getByTestId('confirm-phrase')).toHaveText(name);
	const take = confirm.getByRole('button', { name: 'Confirm' });
	await expect(take).toBeDisabled();
	await confirm.getByRole('textbox').fill('Loud');
	await expect(take).toBeDisabled();
	await confirm.getByRole('textbox').fill(name.toLowerCase());
	await take.tap();
	await expect(author.page).toHaveURL(/\/workshop\/search$/);
	expect((await get(page, `/api/workshop/items/${id}`)).status).toBe(404);
	await adminContext.close();
});

// Pictures (security review W2 A, Trevor 2026-12-18): a Workshop art pack holds its pictures, so
// one that links to them is never published; a script keeps its links, and its page names
// each site they load from.
test('an art pack must hold its pictures, and a script page names where its pictures load from', async ({
	browser
}) => {
	const author = await signedIn(browser, 'framer');
	const mark = `Qp${Date.now().toString(36)}`;
	const linked = await post(author.page, '/api/workshop/publish', {
		kind: 'art-pack',
		name: `${mark} Linked`,
		about: '',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		game: 'wildheart-last-orders',
		file: {
			kind: 'art-pack',
			format: 1,
			id: `linked-${mark.toLowerCase()}`,
			name: 'Linked',
			pictures: { outlaw: 'https://art.test/outlaw.png' }
		}
	});
	expect(linked.status).toBe(400);

	const script = await post(author.page, '/api/workshop/publish', {
		kind: 'script',
		name: `${mark} Lantern`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: [
			{ id: '_meta', name: `${mark} Lantern`, logo: 'https://logos.example.org/lantern.png' },
			'barkeep',
			'outlaw'
		]
	});
	expect(script.body.ok).toBe(true);
	const { page } = await signedIn(browser, 'looker');
	await page.goto(`/workshop/${script.body.id}`);
	await expect(page.getByTestId('workshop-picture-hosts')).toHaveText('logos.example.org');
});

// Version locking and a room's own version (Trevor, 2026-12-18): a kept older version downloads
// by its number, with its own checksum; one whose file is no longer kept doesn't.
test(
	'a kept older version downloads by its number',
	{ tag: '@data-check' },
	async ({ browser }) => {
		const author = await signedIn(browser, 'versioner');
		const first = await post(author.page, '/api/workshop/publish', game);
		const id: string = first.body.id;
		const second = await post(author.page, '/api/workshop/publish', {
			...game,
			id,
			notes: 'Second version.',
			file: { ...game.file, name: 'Hidden Wolves 2' }
		});
		expect(second.body).toEqual({ ok: true, id, version: V(2) });

		const older = await post(author.page, `/api/workshop/items/${id}/versions/${V(1)}/download`);
		expect(older.body).toMatchObject({ id, version: V(1), file: game.file });
		expect(older.body.checksum).toBe(await workshopChecksum(game.file));
		const look = await get(author.page, `/api/workshop/items/${id}/versions/${V(2)}/file`);
		expect(look.body).toMatchObject({ version: V(2), file: { name: 'Hidden Wolves 2' } });
		// Only the download counted.
		expect((await get(author.page, `/api/workshop/items/${id}`)).body.item.downloads).toBe(1);
		expect(
			(await post(author.page, `/api/workshop/items/${id}/versions/${V(3)}/download`)).status
		).toBe(404);
	}
);

// Security review W6 (2026-12-18): a download never silently replaces something else the Library
// keeps under the same id; it asks first.
test('a download asks before replacing another rule with the same id', async ({ browser }) => {
	const author = await signedIn(browser, 'twin');
	const mark = `${Date.now() % 100000}`;
	const first = await post(
		author.page,
		'/api/workshop/publish',
		quietRule(`twin-${mark}`, `First Twin ${mark}`, [])
	);
	const second = await post(
		author.page,
		'/api/workshop/publish',
		quietRule(`twin-${mark}`, `Second Twin ${mark}`, [])
	);

	const { page } = await signedIn(browser, 'collector');
	await page.goto(`/workshop/${first.body.id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	await page.goto(`/workshop/${second.body.id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	const ask = page.getByRole('alertdialog', { name: `Replace First Twin ${mark}?` });
	await expect(ask).toBeVisible();
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page.getByRole('button', { name: 'Add to Library' })).toBeVisible();

	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
});

// A special rule's page says what it does before it is downloaded (Trevor, 2026-12-25: "Build the
// page"): its choices, what it changes and who runs each part, and who made it up.
test("a special rule's page lists its choices, what it changes and its credits", async ({
	browser
}, testInfo) => {
	const author = await signedIn(browser, 'balladeer');
	const file = JSON.parse(
		readFileSync('src/lib/core/testing/special-rules/seat-7.json', 'utf8')
	) as Record<string, unknown>;
	const name = runName('Seat Ballad', testInfo);
	const published = await post(author.page, '/api/workshop/publish', {
		...quietRule('seat-7', name, []),
		file: { ...file, name }
	});
	expect(published.body.ok).toBe(true);
	const plain = await post(
		author.page,
		'/api/workshop/publish',
		quietRule('plain-rule', runName('Plain Rule', testInfo), [])
	);

	const { page } = await signedIn(browser, 'listener');
	await page.goto(`/workshop/${published.body.id}`);
	const choices = page.getByTestId('rule-choices').getByRole('listitem');
	await expect(choices).toHaveCount(4);
	await expect(choices.first()).toContainText('A Terrifying Whisper');
	await expect(choices.first()).toContainText('Starts off');
	await expect(choices.first()).toContainText('Once privately and once publicly');
	await expect(choices.nth(1)).toContainText('you may add its vote to one nomination');
	const seats = page.getByRole('main').locator('[data-part="seats"]');
	await expect(seats).toContainText('Run by the Storyteller');
	await expect(page.getByTestId('workshop-rule-credits').getByRole('link')).toHaveAttribute(
		'href',
		/^https:\/\/beardytas\.com\//
	);

	// A rule with none of them says so.
	await page.goto(`/workshop/${plain.body.id}`);
	await expect(page.getByText('No choices', { exact: true })).toBeVisible();
	await expect(page.getByText('No credits', { exact: true })).toBeVisible();
});

// Connectors (Trevor, 2026-12-18): another site's list of scripts, added from the Workshop and
// searched under Sources. Its page says what it reaches; our server reads the list (faked here,
// as the other sites are), and each script is checked like any other before it is listed.
test('a connector is added from the Workshop, then its scripts are searched', async ({
	browser
}) => {
	const author = await signedIn(browser, 'plumber');
	const mark = `Qc${Date.now().toString(36)}`;
	const published = await post(author.page, '/api/workshop/publish', {
		kind: 'connector',
		name: `${mark} Lists`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: `connector-${mark}`,
			name: `${mark} Lists`,
			reads: 'scripts',
			url: 'https://example.org/scripts.json'
		}
	});
	expect(published.body.ok).toBe(true);
	// A link a connector may not reach is never published.
	const refused = await post(author.page, '/api/workshop/publish', {
		kind: 'connector',
		name: `${mark} Inside`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: { id: `inside-${mark}`, name: 'Inside', reads: 'scripts', url: 'http://127.0.0.1/x' }
	});
	expect(refused.status).toBe(400);

	const { page } = await signedIn(browser, 'fitter');
	await page.route(
		`**/api/workshop/items/${published.body.id}/versions/${V(1)}/connector`,
		(route) =>
			route.fulfill({
				json: {
					version: V(1),
					scripts: [
						{
							name: `${mark} Harvest Moon`,
							author: 'Ana',
							json: [{ id: '_meta', name: `${mark} Harvest Moon` }, 'barkeep', 'outlaw']
						},
						{ name: 'Not a script', author: '', json: [{ id: '_meta' }, 'no-such-character-x'] }
					]
				}
			})
	);
	await page.goto(`/workshop/${published.body.id}`);
	await expect(page.getByTestId('connector-reaches')).toContainText('example.org');
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	await page.evaluate(() => {
		localStorage.setItem('grim-games:scripts:sources', JSON.stringify([]));
	});
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Sources/ }).tap();
	await expect(
		page.getByTestId('search-connectors').getByRole('checkbox', { name: `${mark} Lists` })
	).toBeChecked();
	await page.keyboard.press('Escape');

	await searchWorkshop(page, mark);
	const table = page.getByRole('table', { name: 'Scripts' });
	await expect(
		table.getByRole('button', { name: new RegExp(`^${mark} Harvest Moon`) })
	).toBeVisible();
	await expect(table).toContainText(`${mark} Lists`);
	await table.getByRole('button', { name: new RegExp(`^${mark} Harvest Moon`) }).tap();
	await expect(page.getByTestId('script-pane')).toContainText('Barkeep');
});

// A connector that searches its site page by page (Trevor, 2026-12-24: BotC Scripts and the other
// script sites become connectors): the words go to the site, the next page adds to the end, and
// the site's likes, number and version show.
test('a connector that searches asks its site for the words and the next page', async ({
	browser
}) => {
	const author = await signedIn(browser, 'seeker');
	const mark = `Qs${Date.now().toString(36)}`;
	const published = await post(author.page, '/api/workshop/publish', {
		kind: 'connector',
		name: `${mark} Search`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: `connector-${mark}`,
			name: `${mark} Search`,
			reads: 'scripts',
			url: 'https://example.org/api/scripts',
			fields: { list: 'results', count: 'count', likes: 'votes', number: 'id' },
			search: { page: 'page', words: 'q' }
		}
	});
	expect(published.body.ok).toBe(true);

	const { page } = await signedIn(browser, 'finder');
	const asked: string[] = [];
	await page.route(
		(url) => url.pathname === `/api/workshop/items/${published.body.id}/versions/1000000/connector`,
		(route) => {
			const params = new URL(route.request().url()).searchParams;
			asked.push(params.toString());
			const words = params.get('q') ?? '';
			const at = Number(params.get('page'));
			const first = (at - 1) * 50;
			const count = words ? 1 : 80;
			const scripts = Array.from({ length: Math.min(50, count - first) }, (_, i) => {
				const number = first + i + 1;
				const name = words ? `Found ${words}` : `Script ${number}`;
				return {
					name,
					author: 'Ana',
					json: [{ id: '_meta', name }, 'barkeep', 'outlaw'],
					number,
					likes: 100 - number,
					version: '2.1.0'
				};
			});
			return route.fulfill({
				json: { version: 1, scripts, count, hasMore: first + 50 < count }
			});
		}
	);
	await page.goto(`/workshop/${published.body.id}`);
	await expect(page.getByTestId('connector-reaches')).toContainText('Sends what you search for');
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	await page.evaluate(() => {
		localStorage.setItem('grim-games:scripts:sources', JSON.stringify([]));
	});
	await page.goto('/workshop/search#kind=script');
	const table = page.getByRole('table', { name: 'Scripts' });
	await expect(table.getByRole('button', { name: /^Script 1 / })).toBeVisible();
	await expect(page.getByTestId('picker-status')).toContainText(`80 on ${mark} Search`);
	await table.getByRole('button', { name: /^Script 50 / }).scrollIntoViewIfNeeded();
	await expect(table.getByRole('button', { name: /^Script 80 / })).toBeAttached();
	expect(asked).toEqual(['page=1', 'page=2']);

	await searchWorkshop(page, 'harvest');
	await table.getByRole('button', { name: /^Found harvest/ }).tap();
	expect(asked.at(-1)).toBe('page=1&q=harvest');
	await expect(page.getByTestId('script-pane')).toContainText('Barkeep');
	await expect(page.getByTestId('script-version')).toHaveText('2.1.0');
});

// A connector that says where its site keeps versions offers them, and opens a pasted link to a
// script's page (Trevor, 2026-12-24: BotC Scripts keeps both once it is a connector).
test('a connector offers a script’s other versions, and opens a link to its page', async ({
	browser
}) => {
	// Two accounts sign in, and Search opens three times.
	test.slow();
	const author = await signedIn(browser, 'keeper');
	const mark = `Qv${Date.now().toString(36)}`;
	const published = await post(author.page, '/api/workshop/publish', {
		kind: 'connector',
		name: `${mark} Site`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: `connector-${mark}`,
			name: `${mark} Site`,
			reads: 'scripts',
			url: 'https://example.org/api/scripts',
			fields: {
				number: 'id',
				version: 'version',
				page: 'https://example.org/script/{id}/{version}'
			},
			search: { page: 'page', words: 'q' },
			versions: {
				url: 'https://example.org/api/versions/{number}',
				list: 'versions',
				script: 'https://example.org/api/version/{id}'
			}
		}
	});
	expect(published.body.ok).toBe(true);

	const { page } = await signedIn(browser, 'opener');
	const script = (version: string) => ({
		name: 'Storm Front',
		author: 'Ana',
		json: [
			{ id: '_meta', name: 'Storm Front', author: 'Ana' },
			'barkeep',
			'outlaw',
			...(version === '1.1.0' ? ['saloonowner'] : [])
		],
		number: 19,
		version,
		page: `https://example.org/script/19/${version}`
	});
	await page.route(
		(url) => url.pathname === `/api/workshop/items/${published.body.id}/versions/${V(1)}/connector`,
		(route) => {
			const params = new URL(route.request().url()).searchParams;
			const versions = ['1.1.0', '1.0.0'];
			const want = params.get('version');
			if (!params.has('script')) {
				return route.fulfill({
					json: { version: 1, scripts: [script('1.0.0')], count: 1, hasMore: false }
				});
			}
			const chosen = want === 'latest' ? versions[0] : want;
			return route.fulfill({
				json: { version: 1, versions, ...(chosen ? { script: script(chosen) } : {}) }
			});
		}
	);
	await page.goto(`/workshop/${published.body.id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.evaluate(() => {
		localStorage.setItem('grim-games:scripts:sources', JSON.stringify([]));
	});
	await page.goto('/workshop/search#kind=script');
	const row = page
		.getByRole('table', { name: 'Scripts' })
		.getByRole('button', { name: /^Storm Front/ });
	await row.tap();
	const pane = page.getByTestId('script-pane');
	await expect(pane).toContainText('Barkeep');
	await expect(pane).not.toContainText('Saloon Owner');
	await pane.getByTestId('newer-version').getByRole('button', { name: 'Newer: 1.1.0' }).tap();
	await expect(pane.getByRole('combobox', { name: 'Version' })).toContainText('1.1.0');
	await expect(pane).toContainText('Saloon Owner');
	await expect(pane.getByRole('link', { name: `${mark} Site 1.1.0` })).toHaveAttribute(
		'href',
		'https://example.org/script/19/1.1.0'
	);

	// A link without a version opens the latest.
	await page.reload();
	await searchWorkshop(page, 'https://example.org/script/19');
	await row.tap();
	await expect(pane).toContainText('Saloon Owner');
});

// A connector's site may list scripts by name alone, each loaded when it is opened (Trevor,
// 2026-12-24: the HomeBrew Wiki and Bloodstar become connectors).
test('a connector that only names its scripts loads one when it is opened, then saves it', async ({
	browser
}) => {
	const author = await signedIn(browser, 'lister');
	const mark = `Qn${Date.now().toString(36)}`;
	const published = await post(author.page, '/api/workshop/publish', {
		kind: 'connector',
		name: `${mark} Wiki`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: `connector-${mark}`,
			name: `${mark} Wiki`,
			reads: 'scripts',
			url: 'https://example.org/all',
			open: 'https://example.org/files/{id}.json',
			fields: { id: 'slug', characters: 'characters' }
		}
	});
	expect(published.body.ok).toBe(true);

	const { page } = await signedIn(browser, 'reader');
	const opened: string[] = [];
	const storm = { name: 'Storm Front', author: 'Ana' };
	await page.route(
		(url) => url.pathname === `/api/workshop/items/${published.body.id}/versions/${V(1)}/connector`,
		(route) => {
			const id = new URL(route.request().url()).searchParams.get('id');
			if (id === null) {
				return route.fulfill({
					json: {
						version: 1,
						scripts: [
							{ ...storm, id: 'storm', characters: ['barkeep', 'outlaw'] },
							{ name: 'Rain Dance', author: '', id: 'rain' }
						],
						hasMore: false
					}
				});
			}
			opened.push(id);
			const json = [{ id: '_meta', name: 'Storm Front' }, 'barkeep', 'saloonowner', 'outlaw'];
			return route.fulfill({ json: { version: 1, versions: [], script: { ...storm, json } } });
		}
	);
	await page.goto(`/workshop/${published.body.id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.evaluate(() => {
		localStorage.setItem('grim-games:scripts:sources', JSON.stringify([]));
	});
	await page.goto('/workshop/search#kind=script');
	const table = page.getByRole('table', { name: 'Scripts' });
	await expect(table.getByRole('button', { name: /^Rain Dance/ })).toBeVisible();
	const row = table.getByRole('button', { name: /^Storm Front/ });
	await expect(row).toBeVisible();
	expect(opened).toEqual([]);
	await row.tap();
	const pane = page.getByTestId('script-pane');
	await expect(pane).toContainText('Saloon Owner');
	expect(opened).toEqual(['storm']);
	const save = pane.getByRole('button', { name: 'Save', exact: true });
	await save.tap();
	await expect(save).toHaveAttribute('aria-pressed', 'true');
});

// Trevor, 2026-12-28: a connector's page goes straight to its scripts.
test('a connector’s Search its scripts adds it and searches it alone', async ({ browser }) => {
	const { page } = await signedIn(browser, 'seeker');
	const mark = `Sq${Date.now().toString(36)}`;
	const published = await post(page, '/api/workshop/publish', {
		kind: 'connector',
		name: `${mark} Lists`,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: `connector-${mark}`,
			name: `${mark} Lists`,
			reads: 'scripts',
			url: 'https://example.org/scripts.json'
		}
	});
	expect(published.body.ok).toBe(true);
	await page.route(
		`**/api/workshop/items/${published.body.id}/versions/${V(1)}/connector`,
		(route) =>
			route.fulfill({
				json: {
					version: V(1),
					scripts: [
						{
							name: `${mark} Night`,
							author: '',
							json: [{ id: '_meta', name: `${mark} Night` }, 'barkeep', 'outlaw']
						}
					]
				}
			})
	);
	await page.goto(`/workshop/${published.body.id}`);
	await page.getByRole('button', { name: 'Search its scripts' }).tap();
	await expect(page).toHaveURL(/\/workshop\/search#kind=script&from=/);
	await expect(page.getByRole('table', { name: 'Scripts' })).toContainText(`${mark} Night`);
	await expect(page.getByRole('button', { name: `Sources: ${mark} Lists` })).toBeVisible();
});

test('a new connector needs an https link to another site, then goes to Publish', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'maker');
	await page.goto('/workshop/search#kind=script');
	await page.getByRole('button', { name: /^Sources/ }).tap();
	await page.getByRole('button', { name: 'New connector' }).tap();
	const dialog = page.getByRole('dialog', { name: 'New connector' });
	await dialog.getByLabel('Name').fill('Club lists');
	await dialog.getByLabel('Link to a list of scripts').fill('http://example.org/list.json');
	await expect(dialog.getByText('Use an https link to another site.')).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Next' })).toBeDisabled();
	await dialog.getByLabel('Link to a list of scripts').fill('https://example.org/list.json');
	await dialog.getByRole('button', { name: 'Next' }).tap();
	await expect(page.getByRole('dialog', { name: 'Publish Club lists' })).toBeVisible();
});

// Updates (Trevor, 2026-12-18: "allow version locking, or just setting to 'latest'"): Update
// all updates the items on Latest and leaves the ones kept at their version.
test('Updates lists newer versions, and Update all leaves the items kept at their version', async ({
	browser
}) => {
	const author = await signedIn(browser, 'updater');
	const ids: string[] = [];
	for (const [id, name] of [
		['latest-rule', 'Latest Rule'],
		['kept-rule', 'Kept Rule']
	]) {
		ids.push((await post(author.page, '/api/workshop/publish', quietRule(id, name, []))).body.id);
	}
	const { page } = await signedIn(browser, 'follower');
	for (const id of ids) {
		await page.goto(`/workshop/${id}`);
		await page.getByRole('button', { name: 'Add to Library' }).tap();
		await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	}

	// Both kept for now, so they don't update on their own when the app starts.
	await keepDownloads(page);
	await page.goto('/workshop/updates');
	await expect(page.getByRole('heading', { name: 'Updates' })).toBeVisible();
	await expect(page.getByText('No updates', { exact: true })).toBeVisible();

	for (const [index, [id, name]] of [
		['latest-rule', 'Latest Rule'],
		['kept-rule', 'Kept Rule']
	].entries()) {
		await post(author.page, '/api/workshop/publish', {
			...quietRule(id, name, []),
			id: ids[index],
			notes: `${name} two.`
		});
	}
	await page.getByRole('button', { name: 'Check again' }).tap();
	const list = page.getByTestId('workshop-updates');
	const latest = list.getByRole('listitem').filter({ hasText: 'Latest Rule' });
	const kept = list.getByRole('listitem').filter({ hasText: 'Kept Rule' });
	await expect(latest).toContainText('Version 1.0 to 2.0 · Latest Rule two.');
	await expect(kept).toContainText('Version 1.0 to 2.0');

	await expect(kept.getByRole('button', { name: 'Update' })).toBeDisabled();
	await pickOption(page, latest.getByRole('combobox', { name: 'Version' }), 'Latest');
	await page.getByRole('button', { name: 'Update all' }).tap();
	await expect(latest).toHaveCount(0);
	await expect(kept).toBeVisible();
	await expect(page.getByRole('button', { name: 'Update all' })).toBeDisabled();

	// Kept after a reload, and the item's page has version 1 in the Library.
	await page.reload();
	await expect(kept.getByRole('combobox', { name: 'Version' })).toHaveText('Keep version 1.0');
	await page.goto(`/workshop/${ids[0]}`);
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.goto(`/workshop/${ids[1]}`);
	await expect(page.getByRole('button', { name: 'Update to version 2.0' })).toBeVisible();
});

// Following a creator (M172, Trevor, 2026-12-23): Follow on their profile, then what they
// publish is in Updates, with a Download of its own.
test('someone follows a creator, and downloads their new item from Updates', async ({
	browser
}, testInfo) => {
	const maker = await signedIn(browser, 'followed');
	const { page } = await signedIn(browser, 'fan');
	const profile = `/u/${maker.username}`;

	await maker.page.goto(profile);
	await expect(maker.page.getByRole('button', { name: 'Follow', exact: true })).toBeDisabled();

	await page.goto('/workshop/updates');
	await expect(page.getByText('No new items', { exact: true })).toBeVisible();
	await page.goto(profile);
	await page.getByRole('button', { name: 'Follow', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Following', exact: true })).toBeEnabled();

	const [base, name] = ['Hush Rule', 'Owl Rule'].map((rule) => runName(rule, testInfo));
	const needed = await post(maker.page, '/api/workshop/publish', quietRule('hush-rule', base, []));
	await post(maker.page, '/api/workshop/publish', quietRule('owl-rule', name, [needed.body.id]));

	await page.goto('/workshop/updates');
	const items = page.getByTestId('followed-items').getByRole('listitem');
	await expect(items).toHaveCount(2);
	const owl = items.filter({ hasText: name });
	await expect(owl).toContainText(`Special rule · ${maker.username}`);
	await expect(owl).toContainText('No talking at night.');
	await owl.getByRole('button', { name: `Add ${name} to Library` }).tap();
	// Its button is off while it downloads too, so wait for the message.
	await expect(page.getByText('Added to your Library', { exact: true })).toBeVisible();
	await expect(owl.getByRole('button', { name: `Add ${name} to Library` })).toBeDisabled();
	// It came with the rule it needs.
	await expect(page.getByRole('button', { name: `Add ${base} to Library` })).toBeDisabled();

	await page.reload();
	await expect(page.getByText('No new items', { exact: true })).toBeVisible();

	await page.goto(profile);
	await page.getByRole('button', { name: 'Following', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Follow', exact: true })).toBeEnabled();

	// Signed out, Follow asks you to sign in first.
	const stranger = await (await browser.newContext(testInfo.project.use)).newPage();
	await stranger.goto(profile);
	await stranger.getByRole('button', { name: 'Follow', exact: true }).tap();
	await expect(stranger).toHaveURL(new RegExp(`/sign-in#${profile}$`));
	await expect(stranger.getByText('Sign in to follow creators.')).toBeVisible();
});

// Trevor, 2026-12-25: what someone you block made leaves your lists; a link to it still says why.
test('items and reviews by someone you block leave your lists', async ({ browser }, testInfo) => {
	const maker = await signedIn(browser, 'blockedmaker');
	const { page } = await signedIn(browser, 'blocker');
	const [theirs, mine] = ['Loud Rule', 'Calm Rule'].map((rule) => runName(rule, testInfo));
	const loud = await post(maker.page, '/api/workshop/publish', quietRule('loud-rule', theirs, []));
	const calm = await post(page, '/api/workshop/publish', quietRule('calm-rule', mine, []));
	await post(maker.page, `/api/workshop/items/${calm.body.id}/review`, {
		recommend: false,
		text: 'Too calm for me',
		version: 1
	});
	const rows = () => page.getByTestId('workshop-reviews').getByRole('listitem');

	await page.goto(`/workshop/${calm.body.id}`);
	await openTab(page, 'Reviews');
	await expect(rows()).toHaveCount(1);
	await page.goto(`/u/${maker.username}`);
	await expect(page.getByText(theirs)).toBeVisible();

	const blocked = await post(page, '/api/friends/block', { username: maker.username });
	expect(blocked.status).toBe(200);
	await page.reload();
	await expect(page.getByRole('heading', { name: maker.username })).toBeVisible();
	await expect(page.getByText(theirs)).toHaveCount(0);
	await page.goto(`/workshop/${calm.body.id}`);
	await openTab(page, 'Reviews');
	await expect(page.getByTestId('workshop-score')).toBeVisible();
	await expect(rows()).toHaveCount(0);

	await page.goto(`/workshop/${loud.body.id}`);
	const note = page.getByTestId('workshop-blocked');
	await expect(note).toContainText('You blocked this item’s author');
	await expect(page.getByRole('tab', { name: 'Overview' })).toHaveCount(0);
	await note.getByRole('button', { name: 'Show it' }).tap();
	await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
});

/** A whole game of one's own, Last Orders' parts under its own name. */
const wholeGame = (name: string) => ({
	kind: 'game',
	name,
	about: 'Every part of a game, made in the Game designer.',
	tags: [],
	notes: 'First version.',
	access: 'everyone',
	needs: [],
	file: {
		kind: 'game',
		format: 2,
		id: 'long-nights',
		name,
		version: 1,
		sources: [],
		setup: {},
		game: partsOf(mainGame)
	}
});

// A Workshop game is played from New game, on Latest or a version kept (Trevor, 2026-12-18:
// "a version dropdown"; "allow version locking, or just setting to latest").
test('a downloaded game is in New game, and its Version drop-down keeps a version', async ({
	browser
}) => {
	const author = await signedIn(browser, 'designer');
	const first = await post(author.page, '/api/workshop/publish', wholeGame('Long Nights'));
	await post(author.page, '/api/workshop/publish', {
		...wholeGame('Longer Nights'),
		id: first.body.id,
		notes: 'Renamed.'
	});
	const { page } = await signedIn(browser, 'night-owl');
	await page.goto(`/workshop/${first.body.id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	// Play opens New game with the game chosen, one from the Workshop named as the app's own.
	await page.getByRole('button', { name: 'Play', exact: true }).tap();
	await expect(page).toHaveURL(/\/new-game/);
	await expect(page.getByTestId('new-game-game')).toHaveText('Longer Nights');
	const version = page
		.getByTestId('new-game-version')
		.getByRole('combobox', { includeHidden: true });
	await expect(version).toHaveText('Latest');
	await pickOption(page, version, '1.0');
	// The older version replaces the newer one, and stays until set back to Latest.
	await expect(page.getByTestId('new-game-game')).toHaveText('Long Nights');
	await expect(version).toHaveText('1.0');
	await page.reload();
	await chooseGame(page, 'Long Nights');
	await openGameTab(page, 'About');
	await expect(version).toHaveText('1.0');
	await pickOption(page, version, 'Latest');
	await expect(page.getByTestId('new-game-game')).toHaveText('Longer Nights');
	await expect(version).toHaveText('Latest');
});

// API keys (Trevor, 2026-12-19: "Should be able to generate key to access account of app"): a
// key publishes and lists its account's Workshop items from outside the app, as its scopes and
// items allow, and never favourites or takes down.
test('an API key publishes and lists Workshop items as its scopes allow @data-check', async ({
	browser,
	playwright,
	baseURL
}) => {
	const author = await signedIn(browser, 'keysmith');
	const makeKey = async (scopes: string[], items: string[] | null = null) => {
		const made = await author.page.request.post('/api/account/keys', {
			data: { name: 'Publisher', scopes, items, expires: '30' },
			headers: { Origin: origin(author.page) }
		});
		expect(made.ok()).toBe(true);
		const { key } = (await made.json()) as { key: string };
		const part = () => Math.floor(Math.random() * 254) + 1;
		// No cookie and no Origin: only the key.
		return playwright.request.newContext({
			baseURL,
			extraHTTPHeaders: {
				Authorization: `Bearer ${key}`,
				'CF-Connecting-IP': `10.${part()}.${part()}.${part()}`
			}
		});
	};
	const publish = async (name: string, id?: string) => {
		const item = { ...quietRule(name.toLowerCase().replace(' ', '-'), name, []), id };
		return { ...item, ai: [], checksum: await workshopChecksum(item.file) };
	};

	const writer = await makeKey(['workshop.items:write']);
	const published = await writer.post('/api/workshop/publish', {
		data: await publish('Keyed Rule')
	});
	expect(published.status()).toBe(200);
	const { id } = (await published.json()) as { id: string };
	expect((await get(author.page, `/api/workshop/items/${id}`)).body).toMatchObject({
		item: { name: 'Keyed Rule', author: author.username }
	});
	// A new item isn't a new version, and writing includes reading (M129).
	expect(
		(await writer.post('/api/workshop/publish', { data: await publish('Keyed Rule', id) })).status()
	).toBe(403);
	expect((await writer.get('/api/workshop/mine')).status()).toBe(200);

	// A key limited to one item: its new versions only, and only it in the list.
	const other = await writer.post('/api/workshop/publish', { data: await publish('Other Rule') });
	const otherId = ((await other.json()) as { id: string }).id;
	const limited = await makeKey(['workshop:write', 'workshop.items:read'], [id]);
	expect(
		(
			await limited.post('/api/workshop/publish', { data: await publish('Keyed Rule', id) })
		).status()
	).toBe(200);
	expect(
		(
			await limited.post('/api/workshop/publish', { data: await publish('Other Rule', otherId) })
		).status()
	).toBe(403);
	expect(
		(await limited.post('/api/workshop/publish', { data: await publish('New Rule') })).status()
	).toBe(403);
	const mine = (await (await limited.get('/api/workshop/mine')).json()) as {
		published: { id: string; version: number }[];
	};
	expect(mine.published).toEqual([expect.objectContaining({ id, version: V(2) })]);

	// People and taking down stay with the signed-in person.
	expect(mine).toMatchObject({ teams: [], invitations: [], collaborators: {} });
	expect(
		(
			await limited.post(`/api/workshop/items/${id}/people`, {
				data: { action: 'invite', name: 'anyone' }
			})
		).status()
	).toBe(403);
	// Favourites come with writing to all of Workshop, on the items the key reaches.
	const favourite = async (item: string, on: boolean) =>
		(await limited.post(`/api/workshop/items/${item}/favourite`, { data: { on } })).status();
	expect(await favourite(id, true)).toBe(200);
	expect(await favourite(id, false)).toBe(200);
	expect(await favourite(otherId, true)).toBe(403);
	expect((await limited.post(`/api/workshop/items/${id}/remove`)).status()).toBe(403);
	expect((await get(author.page, `/api/workshop/items/${id}`)).status).toBe(200);

	// Versions write releases a beta, and Item pages write changes the AI statement and sharing,
	// on the items the key reaches (Trevor, 2026-12-23).
	const beta = await limited.post('/api/workshop/publish', {
		data: { ...(await publish('Keyed Rule', id)), beta: true }
	});
	const { version } = (await beta.json()) as { ok: boolean; version: number };
	expect(
		(await limited.post(`/api/workshop/items/${id}/release`, { data: { version } })).ok()
	).toBe(true);
	expect(
		(await limited.post(`/api/workshop/items/${id}/ai`, { data: { parts: ['words'] } })).ok()
	).toBe(true);
	expect(
		(await limited.post(`/api/workshop/items/${id}/share`, { data: { code: 'off' } })).ok()
	).toBe(true);
	for (const action of ['release', 'ai', 'share']) {
		const data = { version: V(1), parts: [], code: 'off' };
		expect(
			(await limited.post(`/api/workshop/items/${otherId}/${action}`, { data })).status()
		).toBe(403);
		expect((await writer.post(`/api/workshop/items/${id}/${action}`, { data })).status()).toBe(403);
	}
});

// My items (Trevor, 2026-12-18, menu option A): what you published, unlisted items too, in
// Search's table; signed out, it asks you to sign in.
test('My items lists what you published, unlisted items too', async ({ browser, page }) => {
	await page.goto('/workshop/my-items');
	await expect(page.getByText('Sign in to see what you’ve published.')).toBeVisible();

	const author = await signedIn(browser, 'lister');
	await post(author.page, '/api/workshop/publish', quietRule('shown-rule', 'Shown Rule', []));
	await post(author.page, '/api/workshop/publish', {
		...quietRule('unlisted-rule', 'Unlisted Rule', []),
		access: 'link'
	});
	await author.page.goto('/workshop/my-items');
	const table = author.page.getByTestId('workshop-table');
	await expect(table.getByRole('link', { name: /^Shown Rule/ })).toBeVisible();
	await expect(table.getByRole('link', { name: /^Unlisted Rule/ })).toBeVisible();
	await table.getByRole('link', { name: /^Unlisted Rule/ }).tap();
	await expect(author.page.getByRole('heading', { name: 'Unlisted Rule' })).toBeVisible();
});

// Items on Latest update on their own when the app starts (Trevor, 2026-12-19); a kept one stays.
test('when the app starts, items on Latest update and kept ones stay', async ({ browser }) => {
	const author = await signedIn(browser, 'autoauthor');
	const names = [
		['auto-rule', 'Auto Rule'],
		['held-rule', 'Held Rule']
	];
	const ids: string[] = [];
	for (const [id, name] of names) {
		ids.push((await post(author.page, '/api/workshop/publish', quietRule(id, name, []))).body.id);
	}
	const { page } = await signedIn(browser, 'autofan');
	for (const id of ids) {
		await page.goto(`/workshop/${id}`);
		await page.getByRole('button', { name: 'Add to Library' }).tap();
		await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	}
	for (const [index, [id, name]] of names.entries()) {
		await post(author.page, '/api/workshop/publish', {
			...quietRule(id, name, []),
			id: ids[index],
			notes: 'Second.'
		});
	}
	// Every page load is an app start, so Held Rule is kept in storage before the next one;
	// the Updates test picks Keep version on screen.
	await page.evaluate((id) => {
		const key = 'grim-games:workshop:downloads:v1';
		const downloads = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, object>;
		downloads[id] = { ...downloads[id], kept: true };
		localStorage.setItem(key, JSON.stringify(downloads));
	}, ids[1]);

	await page.goto('/');
	await expect(page.getByText('Updated a Workshop item')).toBeVisible();
	await page.goto(`/workshop/${ids[0]}`);
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await page.goto(`/workshop/${ids[1]}`);
	await expect(page.getByRole('button', { name: 'Update to version 2.0' })).toBeVisible();
});

// Trevor (2026-12-27): "Update on load should also reflect workshop items if those are separate,
// since they are showing as a popup at the bottom." He picked one list on the update screen.
test('the update screen lists the items that update as the app opens', async ({ browser }) => {
	const author = await signedIn(browser, 'screenauthor');
	const publish = (extra: object) =>
		post(author.page, '/api/workshop/publish', {
			...quietRule('screen-rule', 'Screen Rule', []),
			...extra
		});
	const { id } = (await publish({})).body;
	const { page: fan } = await signedIn(browser, 'screenfan');
	await fan.goto(`/workshop/${id}`);
	await fan.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(fan.getByRole('button', { name: 'In your Library' })).toBeVisible();
	/** The app opened afresh, in a tab of its own, with the faked update worker. */
	const open = async (found: boolean) => {
		const page = await fan.context().newPage();
		await fakeUpdates(page, { found });
		await page.goto('/');
		return page;
	};

	// With a newer build: the items, then the app's changes.
	await publish({ id, notes: 'Second.' });
	let page = await open(true);
	let screen = page.getByTestId('launch-update');
	await expect(screen.getByRole('heading', { name: 'Workshop' })).toBeVisible();
	await expect(screen.getByText('Version 1.0 to 2.0 · Second.')).toBeVisible();
	await expect(screen.getByRole('heading', { name: 'App' })).toBeVisible();
	await expect(screen.getByText('A newer change')).toBeAttached();
	await page.evaluate(() => (window as unknown as FakeWindow).swInstalled());
	await expect(screen.getByRole('button', { name: 'Update now' })).toBeVisible();
	await expect(page.getByText('Updated a Workshop item')).toHaveCount(0);
	await page.close();

	// No newer build: the screen is the items' own, and no popup follows.
	await publish({ id, notes: 'Third.' });
	page = await open(false);
	screen = page.getByTestId('launch-update');
	await expect(screen.getByText('Version 2.0 to 3.0 · Third.')).toBeVisible();
	await expect(screen.getByRole('heading', { name: 'App' })).toHaveCount(0);
	await expect(screen.getByRole('status')).toHaveText('Updated');
	await screen.getByRole('button', { name: 'Open now', exact: true }).tap();
	await expect(screen).toHaveCount(0);
	await expect(menuButton(page)).toBeVisible();
	await expect(page.getByText('Updated a Workshop item')).toHaveCount(0);
});

/** A name of this run's own, for finding its items among other runs'. */
/** Opens one of an item page's tabs, from ⋯ when they don't all fit. */
async function openTab(page: Page, name: string) {
	const tab = page.getByRole('tab', { name: new RegExp(`^${name}`) });
	const more = page.getByRole('button', { name: 'More tabs' });
	await expect(tab.or(more).first()).toBeVisible();
	if (await tab.isVisible()) return tab.tap();
	await more.tap();
	await page.getByRole('menuitem', { name: new RegExp(`^${name}`) }).tap();
}

const runName = (name: string, testInfo: TestInfo) =>
	`${name} ${testInfo.project.name} ${Date.now() % 100000}`;

// Charts (Trevor, 2026-12-18, menu option A): the items ranked one way, narrowed by how long they
// have been in the Workshop (its own drop-down, 2026-12-23), kind and game; a header sorts the
// chart another way, and another chart starts from its own order.
test('Charts rank the items, narrowed by time in the Workshop, kind and game', async ({
	browser
}, testInfo) => {
	// Every run on one server shares its Workshop, so each looks for its own items.
	const [loved, taken] = ['Loved', 'Taken'].map((word) => runName(word, testInfo));
	const author = await signedIn(browser, 'chartist');
	const ids: string[] = [];
	for (const [id, name] of [
		['chart-loved', loved],
		['chart-taken', taken]
	]) {
		ids.push((await post(author.page, '/api/workshop/publish', quietRule(id, name, []))).body.id);
	}
	const { page } = await signedIn(browser, 'chartfan');
	await post(page, `/api/workshop/items/${ids[0]}/favourite`, { on: true });
	for (let i = 0; i < 2; i++) await post(page, `/api/workshop/items/${ids[1]}/download`);

	// One published a year and a half ago that someone downloads now trends like any other.
	const old = Date.now() - 550 * 24 * 60 * 60 * 1000;
	await page.route('**/api/workshop/items', async (route) => {
		const response = await route.fetch();
		const { items } = await response.json();
		await route.fulfill({
			response,
			json: {
				items: items.map((i: { id: string }) => (i.id === ids[1] ? { ...i, published: old } : i))
			}
		});
	});
	await page.goto('/workshop/charts');
	const rows = page
		.getByTestId('workshop-table')
		.locator('.name')
		.filter({ hasText: new RegExp(`^(${loved}|${taken})$`) });
	await expect(rows).toHaveText([loved, taken]);
	await sortBy(page.getByTestId('workshop-table'), 'Downloads');
	await expect(rows).toHaveText([taken, loved]);
	await pickOption(page, page.getByRole('combobox', { name: 'Chart' }), 'Most favourited');
	await expect(rows).toHaveText([loved, taken]);
	await pickOption(page, page.getByRole('combobox', { name: 'Chart' }), 'Most downloaded');
	await expect(rows).toHaveText([taken, loved]);
	// Each kind has its icon, closed and in the list (Trevor, 2026-12-24).
	const kind = page.getByRole('combobox', { name: 'Kind' });
	await expect(kind.locator('.kind svg')).toBeVisible();
	await kind.tap();
	const kinds = page.getByRole('option').filter({ visible: true });
	await expect(kinds.locator('.kind svg')).toHaveCount(await kinds.count());
	await page.keyboard.press('Escape');
	const age = page.getByRole('combobox', { name: 'Time in the Workshop' });
	await pickOption(page, age, 'New this week');
	await expect(rows).toHaveText([loved]);
	await pickOption(page, page.getByRole('combobox', { name: 'Chart' }), 'Trending');
	await expect(rows).toHaveText([loved]);
	await pickOption(page, age, 'Any age');
	await expect(rows).toHaveText([loved, taken]);
	await pickOption(page, page.getByRole('combobox', { name: 'Kind' }), 'Scripts');
	await expect(rows).toHaveCount(0);
});

// Categories (Trevor, 2026-12-18): a card for each game, then its kinds, then the items, with the
// pages above linked on the bar's path.
test('Categories go from a game to its kinds to the items, and back up', async ({
	browser,
	page
}, testInfo) => {
	const name = runName('Sorted Rule', testInfo);
	const author = await signedIn(browser, 'sorter');
	const rule = quietRule('sorted-rule', name, []);
	await post(author.page, '/api/workshop/publish', { ...rule, game: 'botc' });
	const wolves = runName('Sorted Wolves', testInfo);
	await post(author.page, '/api/workshop/publish', {
		...game,
		name: wolves,
		file: { ...game.file, id: 'sorted-wolves', name: wolves }
	});

	await sitesInWorkshop(page);
	await page.goto('/workshop/categories');
	// A game published a moment ago has no cards of its own.
	await page.getByRole('link', { name: wolves }).tap();
	await expect(page.getByRole('heading', { name: wolves, exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: /^Info token sets/ })).toContainText('None');

	const crumbs = page.getByRole('navigation', { name: 'Breadcrumbs' });
	await crumbs.getByRole('link', { name: 'Categories' }).tap();
	await page
		.getByTestId('workshop-categories')
		.getByRole('link', { name: /^Clocktower/ })
		.tap();
	await page.getByRole('link', { name: /^Special rules/ }).tap();
	const row = page.getByTestId('workshop-table').getByText(name, { exact: true });
	await expect(row).toBeVisible();
	await crumbs.getByRole('link', { name: 'Clocktower' }).tap();
	await expect(page.getByRole('link', { name: /^Special rules/ })).toBeVisible();
});

// The Files tab (round 2, Trevor 2026-12-18): a version's files, looked at without downloading.
// A rule's file opens as Inspect shows it, the raw file closed at the end (Trevor, 2026-12-25, on
// the raw one: "Lots of weird data in here").
test("each kept version's files open from Versions without downloading the item", async ({
	browser,
	page
}) => {
	const author = await signedIn(browser, 'filer');
	const rule = quietRule('filed-rule', 'Filed Rule', []);
	const { id } = (await post(author.page, '/api/workshop/publish', rule)).body;
	await post(author.page, '/api/workshop/publish', {
		...rule,
		id,
		notes: 'Second.',
		file: { ...rule.file, setup: { text: ['Whispers allowed.'] } }
	});

	await page.goto(`/workshop/${id}`);
	await expect(page.getByRole('link', { name: 'Search' }).last()).toHaveAttribute(
		'href',
		'/workshop/search'
	);
	await openTab(page, 'Versions');
	const files = page.getByTestId('workshop-files');
	const versions = page.getByTestId('workshop-versions');
	const close = () => page.getByRole('dialog').last().getByRole('button', { name: 'Close' }).tap();
	const rawFile = page.getByRole('dialog').getByRole('button', { name: 'Rule file' });
	const text = page.getByTestId('mode-file-view');
	await versions.getByRole('button', { name: 'View files of version 2.0' }).tap();
	await files.getByRole('button', { name: 'View filed-rule.json' }).tap();
	await expect(page.getByTestId('inspect-about')).toContainText('Whispers allowed.');
	await expect(text).toBeHidden();
	await rawFile.tap();
	await expect(text).toContainText('"text": ["Whispers allowed."]');
	await close();
	await close();

	await versions.getByRole('button', { name: 'View files of version 1.0' }).tap();
	await files.getByRole('button', { name: 'View filed-rule.json' }).tap();
	await expect(page.getByRole('dialog').last()).toContainText('No talking at night.');
	await close();
	await close();
	await expect(page.getByTestId('workshop-downloads')).toHaveText('0');

	// A game mode opens the same way.
	const mode = (
		await post(author.page, '/api/workshop/publish', {
			...rule,
			kind: 'game-mode',
			name: 'Filed Mode',
			file: {
				id: 'filed-mode',
				name: 'Filed Mode',
				revision: 50,
				games: [{ id: 'wildheart-last-orders', version: 1 }],
				sources: [],
				setup: { pool: { kind: 'all-characters', instructions: 'Any character may be in play.' } }
			}
		})
	).body;
	await page.goto(`/workshop/${mode.id}`);
	await openTab(page, 'Versions');
	await versions.getByRole('button', { name: /^View files of version/ }).tap();
	await files.getByRole('button', { name: 'View filed-mode.json' }).tap();
	await expect(page.getByRole('dialog').locator('li[data-part="pool"]')).toBeVisible();
});

// Reviews like Steam's (round 2, approved by Trevor 2026-12-18): one per account, never the
// author's own, edited and deleted by whoever wrote it.
test('people review an item, and change or delete their review', async ({ browser }, testInfo) => {
	const name = runName('Reviewed Rule', testInfo);
	const author = await signedIn(browser, 'penned');
	const item = await post(
		author.page,
		'/api/workshop/publish',
		quietRule('reviewed-rule', name, [])
	);
	const id = item.body.id as string;
	const own = { recommend: true, text: 'Mine is best.', version: V(1) };
	expect((await post(author.page, `/api/workshop/items/${id}/review`, own)).status).toBe(403);

	const other = await signedIn(browser, 'critic');
	await post(other.page, `/api/workshop/items/${id}/review`, {
		recommend: false,
		text: 'No count for 6 players yet.',
		version: V(1)
	});

	const { page } = await signedIn(browser, 'reader');
	await page.goto(`/workshop/${id}`);
	await openTab(page, 'Reviews');
	await page.getByRole('button', { name: 'Yes', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: `Your review of ${name}` });
	await expect(dialog.getByRole('button', { name: 'Post review' })).toBeDisabled();
	await dialog.getByLabel('Your review').fill('Calm first nights.');
	await dialog.getByRole('button', { name: 'Post review' }).tap();

	// It opens on Reviews, with your own first and everyone else's under it.
	const mine = page.getByTestId('workshop-my-review');
	await expect(mine).toContainText('Calm first nights.');
	await expect(mine).toContainText('Recommended');
	await expect(page.getByTestId('workshop-score')).toHaveText('50% of 2 reviews recommend it');
	const list = page.getByTestId('workshop-reviews');
	await expect(list).toContainText('No count for 6 players yet.');
	await expect(list).toContainText('Not recommended');
	await expect(list.getByRole('button', { name: /^Report the review by/ })).toBeVisible();
	await expect(list.getByRole('button', { name: /^Delete/ })).toHaveCount(0);

	await mine.getByRole('button', { name: 'Edit your review' }).tap();
	await dialog.getByText('Not for me').tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(mine).toContainText('Not recommended');
	await expect(mine).toContainText('Edited');
	await expect(page.getByTestId('workshop-score')).toHaveText('0% of 2 reviews recommend it');

	await mine.getByRole('button', { name: 'Delete your review' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText(`Would you recommend ${name}?`)).toBeVisible();
	await expect(page.getByTestId('workshop-score')).toHaveText('0% of 1 review recommends it');

	// Nobody deletes another account's.
	const review = (await get(page, `/api/workshop/items/${id}`)).body.reviews.list[0].id;
	expect((await post(page, `/api/workshop/items/${id}/remove-review`, { review })).status).toBe(
		404
	);
	// The author sees them, with nothing to write, and reads why (Trevor, 2026-12-25: "Review
	// button is unusable").
	await author.page.goto(`/workshop/${id}`);
	await openTab(author.page, 'Reviews');
	await expect(author.page.getByTestId('workshop-cant-review')).toContainText(
		'You can’t review your own item.'
	);
	await expect(author.page.getByRole('button', { name: 'Yes', exact: true })).toHaveCount(0);
});

test('Review signs a person in first, then opens their review', async ({
	browser,
	page
}, testInfo) => {
	const name = runName('Signed Out Rule', testInfo);
	const author = await signedIn(browser, 'maker');
	const item = await post(author.page, '/api/workshop/publish', quietRule('out-rule', name, []));
	const address = `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': address });
	await page.goto(`/workshop/${item.body.id as string}`);
	await openTab(page, 'Reviews');
	await page.getByRole('button', { name: 'Yes', exact: true }).tap();
	await expect(page.getByTestId('sign-in')).toContainText('Sign in to write a review.');
	await signInWithCode(page, `review-${crypto.randomUUID().slice(0, 12)}@example.com`);
	await expect(page.getByRole('dialog', { name: `Your review of ${name}` })).toBeVisible();
});

// Issues for an item's author (round 2, approved by Trevor 2026-12-18): anyone opens one, the
// author answers and closes it, and the page counts the open ones.
test('an issue is opened, answered by the author, and closed', async ({ browser }, testInfo) => {
	const name = runName('Buggy Rule', testInfo);
	const author = await signedIn(browser, 'fixer');
	const item = await post(author.page, '/api/workshop/publish', quietRule('buggy-rule', name, []));
	const id = item.body.id as string;

	const { page } = await signedIn(browser, 'finder');
	await page.goto(`/workshop/${id}`);
	await openTab(page, 'Issues');
	await page.getByRole('button', { name: 'New issue' }).tap();
	const writing = page.getByRole('dialog', { name: `New issue on ${name}` });
	await writing.getByLabel('Title').fill('No count for 6 players');
	await writing.getByLabel('What went wrong').fill('We are often 6.');
	await writing.getByRole('button', { name: 'Post issue' }).tap();
	const list = page.getByTestId('workshop-issues');
	await expect(list).toContainText('No count for 6 players');
	await expect(list).toContainText('#1 by');

	await author.page.goto(`/workshop/${id}`);
	await openTab(author.page, 'Issues');
	await author.page.getByRole('button', { name: /^No count for 6 players/ }).tap();
	const issue = author.page.getByRole('dialog', { name: 'No count for 6 players' });
	await expect(issue).toContainText('We are often 6.');
	await issue.getByLabel('Your reply').fill('Added in the next version.');
	await issue.getByRole('button', { name: 'Reply', exact: true }).tap();
	await expect(issue.getByRole('listitem').last()).toContainText('Added in the next version.');
	await expect(issue.getByRole('listitem').last()).toContainText('Author');
	// The author deletes only their own reply, not the issue someone else opened.
	await expect(issue.getByRole('button', { name: 'Delete this issue' })).toHaveCount(0);
	await issue.getByRole('button', { name: 'Close issue' }).tap();
	await expect(issue.getByRole('button', { name: 'Open again' })).toBeVisible();
	await issue.getByRole('button', { name: 'Close', exact: true }).tap();
	await expect(author.page.getByTestId('workshop-issues')).toHaveCount(0);
	await author.page.getByText('Show closed issues').tap();
	await expect(author.page.getByTestId('workshop-issues')).toContainText('1 reply');

	// Someone else may read it, but not close or delete it.
	const other = await signedIn(browser, 'passer');
	const path = `/api/workshop/items/${id}/issues/1`;
	expect((await get(other.page, path)).body.replies).toHaveLength(1);
	expect((await post(other.page, `${path}/state`, { open: true })).status).toBe(404);
	expect((await post(other.page, `${path}/remove`)).status).toBe(404);
	expect((await post(page, `${path}/remove`)).status).toBe(200);
	expect((await get(page, path)).status).toBe(404);
});

// Collections of any items (round 2, approved by Trevor 2026-12-18): Add to Collection on an item's page
// adds it to one, the Library publishes it, and subscribing brings what is in it now and later.
// Notes on what a collection holds (Trevor, 2026-12-25: "A description for what they like or
// dislike or why it is in the list", "Allow public or private notes").
test('a collector writes a note on each item, and others read only the public one', async ({
	browser
}, testInfo) => {
	const { page } = await signedIn(browser, 'curator');
	const names = [runName('Loud Rule', testInfo), runName('Slow Rule', testInfo)];
	const title = runName('Party Night', testInfo);
	for (const [n, name] of names.entries()) {
		const made = await post(page, '/api/workshop/publish', quietRule(`noted-${n}`, name, []));
		await page.goto(`/workshop/${made.body.id}`);
		await page.getByRole('button', { name: 'Add to Collection', exact: true }).tap();
		const adding = page.getByRole('dialog', { name: `Add ${name} to a collection` });
		if (n === 0) {
			await adding.getByRole('button', { name: 'New collection' }).tap();
			const naming = page.getByRole('dialog', { name: 'New collection' });
			await naming.getByRole('textbox').fill(title);
			await naming.getByRole('button', { name: 'Confirm' }).tap();
		} else {
			// No note before the item is in it.
			await expect(adding.getByRole('button', { name: `Note in ${title}` })).toBeDisabled();
			await adding.getByText(title).tap();
		}
		await expect(adding.getByRole('checkbox', { name: title })).toBeChecked();
		if (n === 0) {
			await adding.getByRole('button', { name: `Note in ${title}` }).tap();
			const writing = page.getByRole('dialog', { name: `Note on ${name}` });
			await writing.getByLabel('Your note').fill('Great for loud groups.');
			await writing.getByRole('button', { name: 'Confirm' }).tap();
			await expect(writing).toBeHidden();
		}
	}

	await page.goto('/library');
	await page.locator('[data-kind="bundle"]', { hasText: title }).tap();
	const opened = page
		.getByRole('dialog', { name: title })
		.or(page.getByRole('region', { name: title }));
	await expect(opened.getByTestId('item-note')).toHaveText('Great for loud groups.');
	await opened.getByRole('button', { name: `Note on ${names[1]}` }).tap();
	const writing = page.getByRole('dialog', { name: `Note on ${names[1]}` });
	await writing.getByLabel('Your note').fill('Sam found it slow.');
	await writing.getByText('Only you', { exact: true }).tap();
	await writing.getByRole('button', { name: 'Confirm' }).tap();
	await expect(opened.getByTestId('item-note')).toHaveText([
		'Great for loud groups.',
		'Only youSam found it slow.'
	]);

	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const dialog = page.getByRole('dialog', { name: /^Publish / });
	await sayNoAi(dialog);
	await dialog.getByLabel('Updates', { exact: true }).fill('First version.');
	await dialog.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);

	const reader = await (await browser.newContext(testInfo.project.use)).newPage();
	const file = reader.waitForResponse(/\/file(\?|$)/);
	await reader.goto(page.url());
	const contents = reader.getByTestId('bundle-contents');
	await expect(contents.getByTestId('item-note')).toHaveText('Great for loud groups.');
	await contents.getByText(names[1]).waitFor();
	// The private one isn't only hidden: it never left the collector's Library.
	expect(await (await file).text()).not.toContain('Sam');
	await reader.getByRole('radiogroup', { name: 'Show as' }).locator('label').last().tap();
	await expect(contents.getByTestId('item-note')).toHaveText('Great for loud groups.');
});

test('a collection is made, published and subscribed to, and brings what is added later', async ({
	browser
}, testInfo) => {
	const author = await signedIn(browser, 'curator');
	const names = [runName('First Rule', testInfo), runName('Second Rule', testInfo)];
	const ids: string[] = [];
	for (const [n, name] of names.entries()) {
		const made = await post(
			author.page,
			'/api/workshop/publish',
			quietRule(`collected-${n}`, name, [])
		);
		ids.push(made.body.id as string);
	}
	const title = runName('Starter Night', testInfo);

	const collect = async (n: number) => {
		await author.page.goto(`/workshop/${ids[n]}`);
		await author.page.getByRole('button', { name: 'Add to Collection', exact: true }).tap();
		return author.page.getByRole('dialog', { name: `Add ${names[n]} to a collection` });
	};
	const publish = async (notes: string) => {
		await author.page.goto('/library');
		await author.page.locator('[data-kind="bundle"]', { hasText: title }).tap();
		const opened = author.page
			.getByRole('dialog', { name: title })
			.or(author.page.getByRole('region', { name: title }));
		await (await itemAction(opened, 'Publish to the Workshop')).tap();
		const dialog = author.page.getByRole('dialog', { name: /^Publish / });
		await sayNoAi(dialog);
		await dialog.getByLabel('Updates', { exact: true }).fill(notes);
		await dialog.getByRole('button', { name: 'Publish', exact: true }).tap();
		await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	};

	await (await collect(0)).getByRole('button', { name: 'New collection' }).tap();
	const naming = author.page.getByRole('dialog', { name: 'New collection' });
	await naming.getByRole('textbox').fill(title);
	await naming.getByRole('button', { name: 'Confirm' }).tap();
	await expect(author.page.getByRole('checkbox', { name: title })).toBeChecked();
	await publish('First version.');
	const id = author.page.url().split('/').at(-1) as string;

	const { page } = await signedIn(browser, 'subscriber');
	await page.goto(`/workshop/${id}`);
	const contents = page.getByTestId('bundle-contents');
	await expect(contents).toContainText(names[0]);
	await expect(contents).toContainText('Not yet');
	await expect(page.getByTestId('bundle-have')).toHaveText('0 of 1');
	await expect(page.getByRole('button', { name: 'Add to Collection', exact: true })).toBeDisabled();
	await page.getByRole('button', { name: 'Subscribe', exact: true }).tap();
	await expect(page.getByTestId('bundle-have')).toHaveText('1 of 1');
	await expect(page.getByTestId('bundle-updates')).toHaveText('Download automatically');
	await expect(contents).toContainText('In your Library');

	// What is added later comes when the app next starts.
	const more = await collect(1);
	await more.getByText(title).tap();
	await expect(more.getByRole('checkbox', { name: title })).toBeChecked();
	await publish('A second rule.');
	await page.goto('/library');
	await expect(page.locator('[data-kind="rule"]', { hasText: names[1] })).toBeVisible();
	await page.goto(`/workshop/${id}`);
	await expect(page.getByTestId('bundle-have')).toHaveText('2 of 2');

	// Unsubscribing leaves the items.
	await page.getByRole('button', { name: 'Subscribed', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Subscribe', exact: true })).toBeVisible();
	await expect(page.getByTestId('bundle-have')).toHaveText('2 of 2');
});

// Scripts on other sites (Trevor, 2026-12-24: "Link to each script"): a collection names them and
// each loads from its own site, on the collection's page and in New game's Collection menu.
/** A public collection that links to two scripts, and someone who has it open. */
async function linkedCup(browser: Browser) {
	const author = await signedIn(browser, 'linker');
	const name = `Cup ${Date.now().toString(36)}`;
	const published = await post(author.page, '/api/workshop/publish', {
		kind: 'bundle',
		name,
		about: '',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file: {
			id: `cup-${name}`,
			name,
			items: [],
			scripts: [
				{
					name: 'Boozling',
					link: 'https://www.botcscripts.com/script/42',
					author: 'Lau',
					note: 'Winner'
				},
				{ name: 'Contempt', link: 'https://drive.google.com/file/d/contempt-file/view' }
			]
		}
	});
	expect(published.body.ok).toBe(true);
	const id = published.body.id as string;

	const { page } = await signedIn(browser, 'cupfan');
	const script = (title: string, last: string) => [
		{ id: '_meta', name: title, author: 'Lau' },
		'barkeep',
		last,
		'outlaw'
	];
	// BotC Scripts isn't in the Library: the app asks its public connector.
	const versions = { '1.0.0': script('Boozling', 'saloonowner') };
	await answerSite(page, BOTC, (asked) =>
		botcAnswer(asked, [{ number: 42, name: 'Boozling', author: 'Lau', versions }])
	);
	await page.route(
		(url) => url.pathname === `/api/workshop/items/${id}/versions/${V(1)}/linked`,
		(route) => {
			expect(new URL(route.request().url()).searchParams.get('script')).toBe('1');
			return route.fulfill({ json: script('Contempt', 'folkhero') });
		}
	);
	await page.goto(`/workshop/${id}`);
	return {
		page,
		id,
		name,
		contents: page.getByTestId('bundle-contents'),
		opened: page.getByRole('dialog', { name: 'Boozling' })
	};
}

test('a collection links to scripts that load from their own sites', async ({ browser }) => {
	// Two accounts sign in.
	test.slow();
	const { page, name, contents, opened } = await linkedCup(browser);
	const boozling = contents.getByRole('button', { name: /Boozling/ });
	await expect(boozling).toContainText('Lau');
	await expect(boozling.getByTestId('item-note')).toHaveText('Winner');
	await expect(contents.getByRole('button', { name: /Contempt/ })).toContainText('Unknown author');
	await contents.getByRole('button', { name: /Boozling/ }).tap();
	await expect(opened).toContainText('Saloon Owner');
	await opened.getByRole('button', { name: 'Close' }).tap();
	await expect(opened).toBeHidden();
	await page.getByRole('button', { name: 'Subscribe', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Subscribed', exact: true })).toBeVisible();
	await page.goto('/library');
	await expect(page.locator('[data-kind="bundle"]', { hasText: name })).toContainText('2 items');
});

test('New game offers the scripts a collection links to, without saving them', async ({
	browser
}) => {
	// Two accounts sign in, and New game opens twice.
	test.slow();
	const { page, id, name, contents, opened } = await linkedCup(browser);
	await page.getByRole('button', { name: 'Subscribe', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Subscribed', exact: true })).toBeVisible();

	await page.goto('/new-game');
	await openGameTab(page, 'Script');
	const menu = page.getByTestId('script-collection').filter({ visible: true });
	const list = page.getByTestId('script-list');
	const before = await list.boundingBox();
	await menu.tap();
	await page.getByRole('option', { name }).tap();
	const chosen = page.getByTestId('script-choice').filter({ visible: true });
	await expect(chosen).toHaveText('Boozling');
	await expect(menu).toContainText(name);
	await expect(page.getByTestId('chosen-script').getByTestId('script-byline')).toHaveText('by Lau');
	// The list keeps its height in every collection, so nothing under it moves.
	expect((await list.boundingBox())?.height).toBe(before?.height);
	await page.getByTestId('script-list').getByText('Contempt').tap();
	await expect(chosen).toHaveText('Contempt');
	await expect(menu).toContainText(name);
	// Play on the collection's page opens New game on that script, in its collection.
	await page.goto(`/workshop/${id}`);
	await contents.getByRole('button', { name: /Boozling/ }).tap();
	await opened.getByRole('button', { name: 'Play', exact: true }).tap();
	await expect(page).toHaveURL(/\/new-game$/);
	await expect(page.getByTestId('about-tab')).toContainText('Boozling');
	await openGameTab(page, 'Script');
	await expect(chosen).toHaveText('Boozling');
	await expect(menu).toContainText(name);
	// Looking through a collection leaves the Library alone.
	await page.goto('/library');
	await expect(page.locator('[data-kind="bundle"]', { hasText: name })).toBeVisible();
	await expect(page.locator('[data-kind="script"]', { hasText: 'Contempt' })).toHaveCount(0);
});

/** Accepts or declines an invitation on My items. */
async function answerInvitation(page: Page, name: string, answer: 'Accept' | 'Decline') {
	await page.goto('/workshop/my-items');
	const row = page.getByTestId('workshop-invitations').getByRole('listitem').filter({
		hasText: name
	});
	await row.getByRole('button', { name: answer }).tap();
	await expect(row).toHaveCount(0);
}

/** Opens an item's Share window from its page. */
async function openShare(page: Page, name: string): Promise<Locator> {
	await page.getByRole('button', { name: 'Share', exact: true }).tap();
	const share = page.getByRole('dialog', { name: `Share ${name}` });
	await expect(share).toBeVisible();
	return share;
}

/** Adds someone in the Share window with what they may do. */
async function addPerson(share: Locator, username: string, role: string) {
	await share.getByLabel('Username').fill(username);
	await pickOption(share.page(), share.getByRole('combobox', { name: 'Role', exact: true }), role);
	await share.getByRole('button', { name: 'Add', exact: true }).tap();
}

// Collaborators (Trevor, 2026-12-18: "allow for multiple people to be contributors and
// collaborators on a workshop item"; mockups-9 A, 2026-12-22: people accept first).
test('a collaborator accepts, publishes a version, is handed the item and lets the other leave', async ({
	browser
}, testInfo) => {
	const name = runName('Shared Rule', testInfo);
	const owner = await signedIn(browser, 'owner');
	const helper = await signedIn(browser, 'helper');
	const made = await post(owner.page, '/api/workshop/publish', quietRule('shared-rule', name, []));
	const id = made.body.id as string;
	const version = {
		...quietRule('shared-rule', name, []),
		id,
		over: V(1),
		notes: 'Fixed the count.'
	};

	await owner.page.goto(`/workshop/${id}`);
	const share = await openShare(owner.page, name);
	await addPerson(share, 'nobody-has-this-name', 'Collaborator');
	await expect(owner.page.getByText('You can’t invite anyone with that username.')).toBeVisible();
	await addPerson(share, helper.username, 'Collaborator');
	await expect(share.getByRole('listitem').filter({ hasText: helper.username })).toContainText(
		'Invited'
	);

	// Until they accept, nobody else sees their name and they can't publish.
	expect((await get(helper.page, `/api/workshop/items/${id}`)).body.people).toEqual([]);
	expect((await post(helper.page, '/api/workshop/publish', version)).body).toEqual({
		ok: false,
		reason: 'not-yours'
	});

	await answerInvitation(helper.page, name, 'Accept');
	await expect(helper.page.getByTestId('workshop-table')).toContainText(name);
	expect((await post(helper.page, '/api/workshop/publish', version)).body).toMatchObject({
		ok: true,
		version: V(2)
	});

	// Its page names both, and who published each version; taking it down stays the owner's.
	await helper.page.goto(`/workshop/${id}`);
	await expect(helper.page.getByTestId('workshop-collaborators')).toHaveText(helper.username);
	await expect(helper.page.getByRole('link', { name: owner.username })).toBeVisible();
	await openTab(helper.page, 'Versions');
	const latest = helper.page.getByTestId('workshop-versions').getByRole('listitem').first();
	await expect(latest).toContainText(helper.username);
	await openManage(helper.page);
	await expect(helper.page.getByRole('button', { name: 'Collaborators' })).toBeVisible();
	await expect(helper.page.getByRole('button', { name: `Take down ${name}` })).toHaveCount(0);
	expect((await post(helper.page, `/api/workshop/items/${id}/remove`)).status).toBe(404);
	expect(
		(
			await post(helper.page, `/api/workshop/items/${id}/people`, {
				action: 'hand-over',
				name: helper.username
			})
		).status
	).toBe(404);

	// Handed over: the helper owns it, and the old owner is a collaborator who may leave.
	await owner.page.reload();
	await openShare(owner.page, name);
	await share.getByRole('combobox', { name: `Role of ${helper.username}` }).tap();
	await owner.page.getByRole('option', { name: 'Hand over' }).tap();
	await owner.page
		.getByRole('alertdialog', { name: `Hand ${name} over to ${helper.username}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(share).toHaveCount(0);
	await openManage(owner.page);
	await owner.page.getByRole('button', { name: 'Collaborators' }).tap();
	const people = owner.page.getByRole('dialog', { name: 'Collaborators' });
	const old = people.getByRole('listitem').filter({ hasText: owner.username });
	await expect(old).toContainText('Collaborator');
	await expect(people.getByRole('listitem').filter({ hasText: helper.username })).toContainText(
		'Owner'
	);
	await old.getByRole('button', { name: 'Leave' }).tap();
	await owner.page
		.getByRole('alertdialog', { name: `Stop working on ${name}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(people).toHaveCount(0);
	await expect(owner.page.getByRole('tab', { name: 'Overview' })).toBeVisible();
	await expect(owner.page.getByRole('button', { name: 'Manage', exact: true })).toHaveCount(0);
	expect((await get(helper.page, `/api/workshop/items/${id}`)).body).toMatchObject({
		item: { author: helper.username, version: V(2) },
		role: 'owner',
		people: []
	});
});

// Private sharing and beta versions (Trevor, 2026-12-22: "Allow private sharing and beta access to
// workshop items"; mockups-13, option A, one Share window).
test('a private item opens for the people added, and its beta only for testers', async ({
	browser
}, testInfo) => {
	const name = runName('Private Rule', testInfo);
	const owner = await signedIn(browser, 'keeper');
	const tester = await signedIn(browser, 'tester');
	const rule = { ...quietRule('private-rule', name, []), access: 'people' };
	const id = (await post(owner.page, '/api/workshop/publish', rule)).body.id as string;

	const { page } = tester;
	await page.goto(`/workshop/${id}`);
	await expect(page.getByText('or it’s private')).toBeVisible();

	await owner.page.goto(`/workshop/${id}`);
	await expect(owner.page.getByTestId('workshop-access')).toHaveText('Only people I add');
	const share = await openShare(owner.page, name);
	await addPerson(share, tester.username, 'Can download');
	const role = share.getByRole('combobox', { name: `Role of ${tester.username}` });
	await expect(role).toHaveText('Can download');

	// No list names a private item, so My items is where the tester finds it.
	await page.goto('/workshop/my-items');
	const given = page.getByTestId('workshop-given').getByRole('listitem').filter({ hasText: name });
	await given.getByRole('link', { name }).tap();
	await expect(page.getByRole('heading', { name })).toBeVisible();
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	// A beta version stays with the testers until it is released.
	const beta = { ...rule, id, beta: true, notes: 'Trying a new count.' };
	expect((await post(owner.page, '/api/workshop/publish', beta)).body).toMatchObject({
		version: V(2)
	});
	await page.reload();
	const channel = page.getByRole('combobox', { name: 'Version' });
	await expect(channel).toHaveText('Latest, version 1.0');
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	// Not a tester, and the item has no code: nothing here speaks of a beta.
	await channel.tap();
	await expect(page.getByRole('option')).toHaveText(['Latest, version 1.0']);
	await expect(page.getByRole('button', { name: 'Enter a beta code' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await pickOption(owner.page, role, 'Beta tester');
	await page.reload();
	await channel.tap();
	await page.getByRole('option', { name: /^Beta, version 2.0/ }).tap();
	await expect(page.getByTestId('workshop-version')).toHaveText('2.0');
	await page.getByRole('button', { name: 'Update to version 2.0' }).tap();
	await page
		.getByRole('alertdialog', { name: `Update ${name}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	await owner.page.reload();
	await openTab(owner.page, 'Versions');
	await owner.page.getByRole('button', { name: 'Release to everyone' }).tap();
	await owner.page
		.getByRole('alertdialog', { name: 'Release version 2.0 to everyone?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(owner.page.getByTestId('workshop-channel')).toHaveText('Latest, version 2.0');
	// Released, it is everyone's, so its owner has no beta to choose either.
	await owner.page.getByTestId('workshop-channel').tap();
	await expect(owner.page.getByRole('option')).toHaveText(['Latest, version 2.0']);
	await owner.page.keyboard.press('Escape');

	await page.goto('/workshop/my-items');
	await given.getByRole('button', { name: `Leave ${name}` }).tap();
	await page
		.getByRole('alertdialog', { name: `Leave ${name}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(given).toHaveCount(0);
	expect((await get(page, `/api/workshop/items/${id}`)).status).toBe(404);
});

// "Beta access may be a code, not just a role" (Trevor, 2026-12-22).
test('a beta code opens a private item and its beta, typed or by its link', async ({
	browser
}, testInfo) => {
	const name = runName('Coded Rule', testInfo);
	const owner = await signedIn(browser, 'coder');
	const rule = { ...quietRule('coded-rule', name, []), access: 'people' };
	const id = (await post(owner.page, '/api/workshop/publish', rule)).body.id as string;
	await post(owner.page, '/api/workshop/publish', { ...rule, id, beta: true });

	await owner.page.goto(`/workshop/${id}`);
	const share = await openShare(owner.page, name);
	await share.getByRole('button', { name: 'New code' }).tap();
	const shown = share.getByTestId('beta-code');
	await expect(shown).toHaveText(/[A-Z0-9]{4}\W?[A-Z0-9]{4}/);
	const code = ((await shown.textContent()) ?? '').replace(/[^A-Z0-9]/g, '');

	// Nobody needs an account to use one.
	const context = await browser.newContext(testInfo.project.use);
	const page = await context.newPage();
	await page.goto(`/workshop/${id}`);
	await page.getByRole('button', { name: 'Enter a beta code' }).tap();
	const enter = page.getByRole('dialog', { name: 'Enter a beta code' });
	const get = enter.getByRole('button', { name: 'Get the beta' });
	await enter.getByRole('textbox').first().tap();
	await page.keyboard.type('ZZZZZZZZ');
	await get.tap();
	await expect(enter.getByRole('alert')).toHaveText('This code doesn’t work.');
	await enter.getByRole('textbox').first().tap();
	for (let i = 0; i < 8; i++) await page.keyboard.press('Backspace');
	await page.keyboard.type(code);
	await get.tap();
	await expect(page.getByRole('heading', { name })).toBeVisible();
	await expect(page.getByTestId('workshop-channel')).toHaveText('Beta, version 2.0');
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();

	// The link enters the code, then leaves the address without it.
	const linked = await (await browser.newContext(testInfo.project.use)).newPage();
	await linked.goto(`/workshop/${id}#beta=${code}`);
	await expect(linked.getByRole('heading', { name })).toBeVisible();
	await expect(linked).toHaveURL(new RegExp(`/workshop/${id}$`));

	// Stopped, it opens nothing any more.
	await owner.page.reload();
	await openShare(owner.page, name);
	await expect(share.getByTestId('workshop-beta-code')).toContainText('Entered 2 times.');
	await share.getByRole('button', { name: 'Stop code' }).tap();
	await owner.page
		.getByRole('alertdialog', { name: 'Stop this code?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(share.getByRole('button', { name: 'Stop code' })).toBeDisabled();
	await linked.reload();
	await expect(linked.getByText('or it’s private')).toBeVisible();
});

/** Picks an option that has a line under its name, which `pickOption` can't match. */
async function pickNoted(scope: Locator, select: string, name: string) {
	const trigger = scope.getByRole('combobox', { name: select });
	await trigger.tap();
	await scope
		.page()
		.getByRole('option', { name: new RegExp(`^${name}`) })
		.tap();
	await expect(trigger).toHaveText(name);
}

test('Publish sets who can see an item, and sends a new version to testers only', async ({
	browser
}, testInfo) => {
	const name = runName('Hidden Rule', testInfo);
	const { page } = await signedIn(browser, 'sharer');
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'hidden-rule.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(quietRule('hidden-rule', name, []).file))
	});
	const opened = page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	let publish = page.getByRole('dialog', { name: `Publish ${name}` });
	// The first version is there for everyone who can see it.
	await expect(publish.getByRole('combobox', { name: 'Release to' })).toBeDisabled();
	await pickNoted(publish, 'Who can see it', 'Anyone with the link');
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page.getByTestId('workshop-access')).toHaveText('Anyone with the link');
	const id = page.url().split('/').at(-1) ?? '';
	const listed = (await get(page, '/api/workshop/items')).body.items as { id: string }[];
	expect(listed.some((item) => item.id === id)).toBe(false);

	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	publish = page.getByRole('dialog', { name: `Publish a new version of ${name}` });
	await pickNoted(publish, 'Release to', 'Beta testers only');
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('For testers.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await openTab(page, 'Versions');
	const newest = page.getByTestId('workshop-versions').getByRole('listitem').first();
	await expect(newest).toContainText('Version 2.0');
	await expect(newest).toContainText('Beta');
	expect((await get(page, `/api/workshop/items/${id}`)).body.item.version).toBe(V(1));
});

// Team accounts (Trevor, 2026-12-19: "Publish keys plus team accounts"; mockups-9 A).
test('a team member publishes as the team, and manages what it published', async ({
	browser
}, testInfo) => {
	const title = runName('Team Rule', testInfo);
	const team = await signedIn(browser, 'studio');
	const { page, username } = await signedIn(browser, 'member');

	await team.page.goto('/account');
	await team.page.getByRole('button', { name: 'Members' }).tap();
	const members = team.page.getByRole('dialog', { name: `${team.username}’s team` });
	await members.getByLabel('Username').fill(username);
	await members.getByRole('button', { name: 'Invite' }).tap();
	await expect(members.getByRole('listitem').filter({ hasText: username })).toContainText(
		'Invited'
	);

	const file = quietRule('team-rule', title, []);
	const asTeam = { ...file, as: team.username };
	expect((await post(page, '/api/workshop/publish', asTeam)).body.ok).toBe(false);
	await answerInvitation(page, team.username, 'Accept');

	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'team-rule.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(file.file))
	});
	const opened = page
		.getByRole('dialog', { name: title })
		.or(page.getByRole('region', { name: title }));
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${title}` });
	const as = publish.getByRole('combobox', { name: 'Publish as' });
	await expect(as).toHaveText(new RegExp(username));
	await pickOption(page, as, team.username);
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();

	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	await expect(page.getByRole('link', { name: team.username })).toBeVisible();
	await openManage(page);
	await expect(page.getByRole('button', { name: `Take down ${title}` })).toBeVisible();
	const id = page.url().split('/').pop()!;
	expect((await get(team.page, '/api/workshop/mine')).body.published).toMatchObject([
		{ id, author: team.username }
	]);

	// Account lists the team when opened from a page that hadn't asked for it, as FAQ hasn't
	// (Library and My items have).
	await page.goto('/faq');
	await goTo(page, 'You', 'Profile');
	await page
		.getByTestId('profile-account')
		.getByRole('button', { name: 'Account', exact: true })
		.tap();
	const sheet = page.getByRole('dialog', { name: 'Account', exact: true });
	await expect(sheet.getByText(`You can publish as ${team.username}`)).toBeVisible();

	// Leaving the team there: its items are no longer theirs to change.
	await sheet.getByRole('button', { name: `Leave ${team.username}` }).tap();
	await page
		.getByRole('alertdialog', { name: `Stop working on ${team.username}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(sheet.getByText(`You can publish as ${team.username}`)).toHaveCount(0);
	expect((await post(page, `/api/workshop/items/${id}/remove`)).status).toBe(404);
});

// Deleting an account takes its items down, unless one is handed over first (Trevor, 2026-12-18:
// "Delete them, offer hand-over first").
test('deleting an account hands an item over to its collaborator and takes the rest down', async ({
	browser
}, testInfo) => {
	const names = [runName('Kept Rule', testInfo), runName('Gone Rule', testInfo)];
	const owner = await signedIn(browser, 'leaver');
	const helper = await signedIn(browser, 'heir');
	const ids: string[] = [];
	for (const name of names) {
		const made = await post(owner.page, '/api/workshop/publish', quietRule('a-rule', name, []));
		ids.push(made.body.id as string);
	}
	const invite = { action: 'invite', name: helper.username };
	expect((await post(owner.page, `/api/workshop/items/${ids[0]}/people`, invite)).body.ok).toBe(
		true
	);
	await answerInvitation(helper.page, names[0], 'Accept');

	await owner.page.goto('/account');
	await owner.page.getByRole('button', { name: 'Delete account' }).tap();
	const confirm = owner.page.getByRole('alertdialog', { name: 'Delete your account?' });
	const items = confirm.getByTestId('delete-workshop-items');
	await expect(items.getByRole('listitem')).toHaveCount(2);
	await expect(items.getByRole('combobox')).toHaveCount(1);
	await pickOption(owner.page, items.getByRole('combobox'), helper.username);
	const phrase = await confirm.getByTestId('confirm-phrase').innerText();
	await confirm.getByRole('textbox').fill(phrase);
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(owner.page.getByTestId('account-email')).toHaveCount(0);

	expect((await get(helper.page, `/api/workshop/items/${ids[0]}`)).body).toMatchObject({
		item: { author: helper.username },
		role: 'owner',
		people: []
	});
	expect((await get(helper.page, `/api/workshop/items/${ids[1]}`)).status).toBe(404);
});

// A profile lists what someone published, one section per game (Trevor, 2026-12-22: "Scripts
// could be for multiple games. Should be by game"; mockups-11 A).
test('a profile lists items and scripts by game, and its owner publishes a script from it', async ({
	browser
}, testInfo) => {
	const { page, username } = await signedIn(browser, 'lister');
	await addGameFiles(page, 'werewolf');
	const names = ['Dusk Rule', 'Village Rule', 'Village Script', 'Friday Script'].map((name) =>
		runName(name, testInfo)
	);
	const [dusk, village, villageScript, friday] = names;
	await post(page, '/api/workshop/publish', quietRule('dusk-rule', dusk, []));
	await post(page, '/api/workshop/publish', {
		...quietRule('village-rule', village, []),
		// The item `addGameFiles` puts Werewolf in the Library as.
		game: 'werewolf00'
	});
	for (const [name, meta] of [
		[villageScript, { ruleset: 'werewolf' }],
		[friday, {}]
	] as const) {
		const json = [{ id: '_meta', name, ...meta }, 'barkeep', 'outlaw'];
		const hash = sharedRefHash({ kind: 'inline', payload: await encodeSharedScript(json) });
		expect((await post(page, '/api/friends/scripts/publish', { name, hash })).status).toBe(200);
	}

	// Anyone sees them, each under its game, with no way to publish.
	const stranger = await (await browser.newContext(testInfo.project.use)).newPage();
	await addGameFiles(stranger, 'werewolf');
	await stranger.goto(`/u/${username}`);
	const section = (on: Page, game: string) =>
		on
			.getByTestId('profile-items')
			.locator('section')
			.filter({ has: on.getByRole('heading', { name: game }) });
	const clocktower = section(stranger, 'Last Orders').getByRole('listitem');
	await expect(clocktower).toHaveCount(2);
	await expect(clocktower.first()).toContainText(dusk);
	await expect(clocktower.last()).toContainText('Script, only on this profile');
	const werewolf = section(stranger, 'Werewolf').getByRole('listitem');
	await expect(werewolf).toHaveCount(2);
	await expect(werewolf.first()).toContainText(village);
	await expect(werewolf.last()).toContainText(villageScript);
	await expect(stranger.getByRole('button', { name: /to the Workshop$/ })).toHaveCount(0);
	await clocktower.first().getByRole('link').tap();
	await expect(stranger).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);

	// Its owner publishes one, which is then listed once, as a Workshop item.
	await page.goto(`/u/${username}`);
	await page.getByRole('button', { name: `Publish ${friday} to the Workshop` }).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${friday}` });
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	await page.goto(`/u/${username}`);
	const mine = section(page, 'Last Orders').getByRole('listitem');
	await expect(mine).toHaveCount(2);
	await expect(mine.filter({ hasText: friday })).toContainText('Downloads');
	await expect(section(page, 'Werewolf').getByRole('listitem')).toHaveCount(2);
});

// Trevor (2026-12-22): "Allow users to set if AI was used in the creation of a workshop item, or
// perhaps an inverse, no ai was used statement?" (mockups-14 A: both answers, required).
test('Publish asks whether AI was used, the page says it, Search filters by it, an admin corrects it', async ({
	browser
}, testInfo) => {
	// Three accounts sign in, more than a busy machine can always fit in 30 seconds.
	test.slow();
	const name = runName('Lantern Rule', testInfo);
	const { page } = await signedIn(browser, 'lantern');
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'lantern-rule.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(quietRule('lantern-rule', name, []).file))
	});
	const opened = page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${name}` });
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	// It waits for an answer, and AI helped create it for what AI made.
	const send = publish.getByRole('button', { name: 'Publish', exact: true });
	const words = publish.getByRole('button', { name: 'Words', exact: true });
	await expect(send).toBeDisabled();
	await expect(words).toBeDisabled();
	await pickOption(page, publish.getByRole('combobox', { name: 'AI use' }), 'AI helped create it');
	await expect(send).toBeDisabled();
	await words.tap();
	await publish.getByRole('button', { name: 'Pictures', exact: true }).tap();
	await send.tap();

	const said = page.getByTestId('workshop-ai');
	await expect(said).toContainText('AI helped create it: words, pictures');
	await expect(said).toContainText('Stated by the author');
	const itemUrl = page.url();

	// Search finds it under AI helped create it, and not under No AI used.
	const reader = (await signedIn(browser, 'chooser')).page;
	await reader.goto('/workshop/search');
	await searchWorkshop(reader, name);
	const row = reader.getByTestId('workshop-table').getByRole('link', { name: new RegExp(name) });
	const filter = (await moreFilters(reader)).getByRole('combobox', { name: 'AI use' });
	await pickOption(reader, filter, 'No AI used');
	await expect(row).toHaveCount(0);
	await pickOption(reader, filter, 'AI helped create it');
	await expect(row).toBeVisible();

	// Only who works on it changes it, from its page.
	await reader.goto(itemUrl);
	await expect(reader.getByTestId('workshop-ai')).toContainText('AI helped create it');
	await expect(reader.getByRole('button', { name: 'Manage', exact: true })).toHaveCount(0);
	const change = async (on: Page, use: string) => {
		await openManage(on);
		await on.getByRole('button', { name: 'Change AI use' }).tap();
		const dialog = on.getByRole('dialog', { name: 'AI use' });
		await pickOption(on, dialog.getByRole('combobox', { name: 'AI use' }), use);
		return dialog;
	};
	await (await change(page, 'No AI used')).getByRole('button', { name: 'Confirm' }).tap();
	await expect(said).toContainText('No AI used');

	// Made by people, and AI only turned it into the app's file (Trevor, 2026-12-23).
	const added = 'AI only added it to the app';
	await (await change(page, added)).getByRole('button', { name: 'Confirm' }).tap();
	await expect(said).toContainText(added);
	await reader.goto('/workshop/search');
	await searchWorkshop(reader, name);
	await moreFilters(reader);
	await pickOption(reader, filter, 'AI helped create it');
	await expect(row).toHaveCount(0);
	await pickOption(reader, filter, added);
	await expect(row).toBeVisible();

	// An admin's correction stays: its author can't change it, on the page or with a new version.
	const adminContext = await browser.newContext(testInfo.project.use);
	const admin = await adminContext.newPage();
	await signIn(admin, listedAdmin(testInfo, 9));
	await admin.goto(itemUrl);
	const correct = await change(admin, 'AI helped create it');
	await correct.getByRole('button', { name: 'Rules', exact: true }).tap();
	await correct.getByRole('button', { name: 'Confirm' }).tap();
	await expect(admin.getByTestId('workshop-ai')).toContainText('Corrected by an admin');
	await adminContext.close();
	await page.reload();
	await expect(said).toContainText('AI helped create it: rules');
	await openManage(page);
	await expect(page.getByRole('button', { name: 'Change AI use' })).toBeDisabled();
	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const again = page.getByRole('dialog', { name: `Publish a new version of ${name}` });
	await expect(again.getByRole('combobox', { name: 'AI use' })).toBeDisabled();
	await expect(again).toContainText('Corrected by an admin');
});

// Trevor, 2026-12-25: "Always opens on achievements, not all".
test('a link to one kind sets Search for that visit; Back keeps it and the menu opens all', async ({
	browser
}, testInfo) => {
	const name = runName('Kept Rule', testInfo);
	const { page } = await signedIn(browser, 'searcher');
	await post(page, '/api/workshop/publish', quietRule('kept-rule', name, []));
	const kind = page.getByRole('combobox', { name: 'Kind' });
	await page.goto('/achievements');
	await page.getByRole('button', { name: 'Find sets in the Workshop' }).tap();
	await expect(kind).toHaveText('Achievements');

	await pickOption(page, kind, 'Special rules');
	await searchWorkshop(page, name);
	await page.getByTestId('workshop-table').getByText(name, { exact: true }).tap();
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	await page.goBack();
	await expect(kind).toHaveText('Special rules');
	await page.goForward();
	const crumbs = page.getByRole('navigation', { name: 'Breadcrumbs' });
	await crumbs.getByRole('link', { name: 'Search' }).tap();
	await expect(kind).toHaveText('Special rules');
	await page.reload();
	await expect(kind).toHaveText('Special rules');

	await goTo(page, 'Workshop', 'Search');
	await expect(kind).toHaveText('All kinds');
	await goTo(page, 'Workshop', 'Charts');
	await goTo(page, 'Workshop', 'Search');
	await expect(kind).toHaveText('All kinds');
});

// Trevor, 2026-12-25: "Just a + button", "tell if item is added or not from that screen as well",
// "remove to library, from same button that added".
test('the + in Search adds an item with what it depends on, shows it has it, and takes it out again', async ({
	browser
}, testInfo) => {
	// Two accounts sign in and three pages load twice over.
	test.slow();
	const author = await signedIn(browser, 'plusmaker');
	const base = runName('Plus Base', testInfo);
	const top = runName('Plus Top', testInfo);
	const ids = [base, top].map((name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
	const first = await post(author.page, '/api/workshop/publish', quietRule(ids[0], base, []));
	await post(author.page, '/api/workshop/publish', quietRule(ids[1], top, [first.body.id]));

	// Adding needs no account.
	const context = await browser.newContext(testInfo.project.use);
	const page = await context.newPage();
	await page.goto('/workshop/search');
	await searchWorkshop(page, base.replace('Plus Base', '').trim());
	const has = (name: string) =>
		page.getByRole('button', { name: `${name} in your Library`, exact: true });
	await expect(has(top)).toHaveAttribute('aria-pressed', 'false');
	const box = (await has(top).boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);

	// What it depends on comes with it, and the row stays where it is.
	await has(top).tap();
	await expect(has(top)).toHaveAttribute('aria-pressed', 'true');
	await expect(has(base)).toHaveAttribute('aria-pressed', 'true');
	await expect(page).toHaveURL(/\/workshop\/search$/);
	expect((await has(top).boundingBox())!.y).toBe(box.y);

	// Something else needs this one, so it asks first and names it.
	await has(base).tap();
	const asks = page.getByRole('alertdialog', { name: `Remove ${base} from your Library?` });
	await expect(asks).toContainText(top);
	await asks.getByRole('button', { name: 'Cancel' }).tap();
	await expect(has(base)).toHaveAttribute('aria-pressed', 'true');

	// Out at once, and Undo brings it back.
	await has(top).tap();
	await expect(has(top)).toHaveAttribute('aria-pressed', 'false');
	await page.getByRole('button', { name: 'Undo' }).tap();
	await expect(has(top)).toHaveAttribute('aria-pressed', 'true');
	await page.goto('/library');
	const rule = (name: string) => page.locator('[data-kind="rule"]', { hasText: name });
	await expect(rule(top)).toBeVisible();

	// Left without Undo it is gone for good; what came with it stays.
	await page.goto('/workshop/search');
	await searchWorkshop(page, top);
	await has(top).tap();
	await expect(page.getByText(`${top} removed from your Library`)).toBeVisible();
	await goTo(page, 'Workshop', 'Library');
	await expect(rule(base)).toBeVisible();
	await expect(rule(top)).toHaveCount(0);

	// The item's own page has the same switch.
	await page.goto(`/workshop/${first.body.id}`);
	await page.getByRole('button', { name: 'In your Library', exact: true }).tap();
	const add = page.getByRole('button', { name: 'Add to Library', exact: true });
	await expect(add).toBeVisible();
	// Pressed while Undo is up, it is that Undo.
	await add.tap();
	await page.getByRole('button', { name: 'In your Library', exact: true }).tap();
	await expect(add).toBeVisible();
	await page.goto('/library');
	await expect(rule(top)).toHaveCount(0);
	await expect(rule(base)).toHaveCount(0);
	await context.close();
});
