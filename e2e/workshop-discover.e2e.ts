import { expect, test, type Page } from '@playwright/test';
import { FIRST_GAME } from '../src/lib/core/data/games/first-game.ts';
import type { WorkshopItem, WorkshopPage } from '../src/lib/core/workshop/workshop.ts';
import { WORKSHOP_KINDS, workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { FIRST_VERSION } from '../src/lib/core/workshop/workshop-version.ts';
import { listedAdmin, signIn } from './admin.ts';
import { signedIn } from './friends.ts';
import { chooseScript, pickOption } from './new-game.ts';
import { openManage } from './tabs.ts';

// Discover, the Workshop's front page (plan M206; Trevor, 2026-12-26, picked "A: Front page").

const DAY = Date.UTC(2026, 11, 25);
let made = 0;
function item(name: string, more: Partial<WorkshopItem> = {}): WorkshopItem {
	return {
		id: `discover${String(++made).padStart(2, '0')}`,
		kind: 'game',
		name,
		about: `What ${name} is about.`,
		tags: [],
		author: 'jonah',
		version: FIRST_VERSION,
		published: DAY + made,
		updated: DAY,
		downloads: 0,
		favourites: 0,
		access: 'everyone',
		needs: [],
		...more
	};
}

const pick = item('Lantern Night', { picked: DAY, players: { min: 5, max: 12 }, downloads: 90 });
const large = item('Harvest Moon', { players: { min: 6, max: 20 }, downloads: 40 });
const small = item('Three Coins', { players: { min: 3, max: 5 }, downloads: 30 });
const extra = item('Long Nights', {
	kind: 'special-rule',
	// The Workshop files what is for the app's own game under that game's item.
	game: FIRST_GAME.item,
	downloads: 20
});
const sounds = item('Town bells', { kind: 'sound-pack', count: 3 });
const rules = Array.from({ length: 6 }, (_, i) =>
	item(`Quiet rule ${i + 1}`, { kind: 'special-rule' })
);
const all = [pick, large, small, extra, sounds, ...rules];

const row = (page: Page, name: string) => page.getByTestId(`discover-${name}`);
const names = (page: Page, name: string) => row(page, name).getByTestId('discover-card');

test('Discover leads with the pick, then games for this many players and extras', async ({
	page
}) => {
	let arrive = () => {};
	const released = new Promise<void>((resolve) => (arrive = resolve));
	await page.route('**/api/workshop/items', async (route) => {
		await released;
		await route.fulfill({ json: { items: all } });
	});
	await page.goto('/workshop/discover');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover');
	// It has its shape while it loads, so nothing moves as the cards come in.
	await expect(row(page, 'few').locator('[data-placeholder]').first()).toBeAttached();
	const top = async () => (await row(page, 'games').boundingBox())!.y;
	const waiting = await top();
	arrive();

	const lead = page.getByTestId('discover-lead');
	await expect(lead).toContainText('Our pick');
	await expect(lead.getByRole('heading')).toHaveText(pick.name);
	expect(Math.abs((await top()) - waiting)).toBeLessThan(2);

	await expect(names(page, 'games')).toHaveCount(2);
	await expect(names(page, 'games').first()).toContainText(large.name);
	await pickOption(page, page.getByRole('combobox', { name: 'How many are playing' }), '4 players');
	await expect(names(page, 'games')).toHaveCount(1);
	await expect(names(page, 'games')).toContainText(small.name);
	const before = await top();
	await pickOption(
		page,
		page.getByRole('combobox', { name: 'How many are playing' }),
		'30 players'
	);
	await expect(row(page, 'games')).toContainText('No games for 30 players');
	expect(await top()).toBe(before);

	await expect(names(page, 'extras')).toHaveCount(1);
	await expect(names(page, 'extras')).toContainText(extra.about);
	await expect(names(page, 'looks')).toHaveCount(1);
	await expect(names(page, 'looks')).toContainText('3 sounds');

	// Show others goes on to what the row hasn't shown yet.
	const shown = await names(page, 'few').getByRole('link').allInnerTexts();
	expect(shown).toHaveLength(5);
	await page.getByRole('button', { name: 'Show others' }).tap();
	await expect
		.poll(async () => (await names(page, 'few').getByRole('link').allInnerTexts())[0])
		.not.toBe(shown[0]);

	// A card opens its item's page.
	await names(page, 'extras').getByRole('link').tap();
	await expect(page).toHaveURL(new RegExp(`/workshop/${extra.id}$`));
});

test("Discover's search box opens Search with the words typed, and Categories is beside it", async ({
	page
}) => {
	await page.route('**/api/workshop/items', (route) => route.fulfill({ json: { items: all } }));
	await page.goto('/workshop/discover');
	const box = page.getByRole('searchbox', { name: 'Search everything' });
	await box.fill('three coins');
	await box.press('Enter');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Search');
	await expect(page.getByTestId('workshop-table').getByRole('rowheader')).toHaveCount(1);
	await expect(page.getByTestId('workshop-table')).toContainText(small.name);
	await page.goBack();
	await page.getByRole('link', { name: 'Categories' }).tap();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Categories');
});

/** Publishes a rule named `name` as this page's account; its id. */
async function publishRule(page: Page, name: string): Promise<string> {
	const file = {
		kind: 'special-rule',
		format: 2,
		id: 'discovered-rule',
		name,
		games: [{ id: 'wildheart-last-orders', version: 1 }],
		sources: [],
		setup: { text: ['Everyone whispers.'] }
	};
	const published = await page.request.post('/api/workshop/publish', {
		headers: { Origin: new URL(page.url()).origin },
		data: {
			kind: 'special-rule',
			name,
			about: 'Everyone whispers.',
			game: 'wildheart-last-orders',
			tags: [],
			notes: 'First version.',
			access: 'everyone',
			needs: [],
			ai: [],
			file,
			checksum: await workshopChecksum(file, undefined)
		}
	});
	const { id, ok } = await published.json();
	expect(ok).toBe(true);
	return id;
}

test('a game played on this device gets its own row of extras', async ({ page }) => {
	await page.route('**/api/workshop/items', (route) => route.fulfill({ json: { items: all } }));
	await page.goto('/workshop/discover');
	await expect(page.getByRole('heading', { name: /^More for / })).toBeVisible();
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await page.goto('/workshop/discover');
	await expect(page.getByRole('heading', { name: /^Because you play / })).toBeVisible();
	await expect(names(page, 'extras')).toContainText(extra.name);
});

test('an admin picks an item on its page, and Discover shows it at the top', async ({
	browser
}, testInfo) => {
	const { page } = await signedIn(browser, 'picker');
	const name = `Picked ${testInfo.project.name} ${Date.now().toString(36)}`;
	const id = await publishRule(page, name);
	// Its author isn't asked: only an admin has the row.
	await page.goto(`/workshop/${id}`);
	await openManage(page);
	await expect(page.getByTestId('workshop-manage')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Pick it' })).toHaveCount(0);

	const admin = await (await browser.newContext(testInfo.project.use)).newPage();
	await signIn(admin, listedAdmin(testInfo, 16));
	await admin.goto(`/workshop/${id}`);
	await openManage(admin);
	await admin.getByRole('button', { name: 'Pick it' }).tap();
	await expect(admin.getByRole('button', { name: 'Remove pick' })).toBeVisible();

	// The other project may have picked its own meanwhile, so it leads or is beside the lead.
	await page.goto('/workshop/discover');
	await expect(page.getByTestId('discover-lead')).toContainText('Our pick');
	const front = page.getByTestId('discover-front');
	await expect(front).toContainText(name);

	await admin.getByRole('button', { name: 'Remove pick' }).tap();
	await expect(admin.getByRole('button', { name: 'Pick it' })).toBeVisible();
	const listed = await (await page.request.get('/api/workshop/items')).json();
	expect(listed.items.find((i: WorkshopItem) => i.id === id).picked).toBeUndefined();
});

test('the + on a card adds the item and takes it out, and the card stays where it is', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'adder');
	const id = await publishRule(page, `Added ${Date.now().toString(36)}`);
	// Only this item is real, so nothing other tests publish moves it.
	await page.route('**/api/workshop/items', async (route) => {
		const response = await route.fetch();
		const { items } = (await response.json()) as { items: WorkshopItem[] };
		const mine = items.filter((i) => i.id === id).map((i) => ({ ...i, published: 0 }));
		await route.fulfill({ json: { items: [pick, large, small, sounds, ...mine] } });
	});
	await page.goto('/workshop/discover');
	const cards = names(page, 'few');
	const card = cards.filter({ hasText: 'Added' });
	await expect(card).toBeVisible();
	const order = await cards.allInnerTexts();
	const add = card.getByRole('button');
	await expect(add).toHaveAttribute('aria-pressed', 'false');
	await add.tap();
	await expect(add).toHaveAttribute('aria-pressed', 'true');
	expect(await cards.allInnerTexts()).toEqual(order);
	await add.tap();
	await expect(add).toHaveAttribute('aria-pressed', 'false');
});

// Trevor, 2026-12-31, picked "A: Close-up": a card shows the item in use, not an emoji.
test('a card and an item page show the item in use, or its icon when that can’t be had', async ({
	page
}) => {
	const seat = (name: string, icon: string) => ({
		name,
		picture: { src: `/data/icons/emoji/${icon}.svg`, colour: '#1f6fb8' },
		reminders: []
	});
	const closeUp = { show: 'board', seats: [seat('Baker', 'house'), seat('Fox', 'fox')] };
	await page.route('**/api/workshop/items', (route) => route.fulfill({ json: { items: all } }));
	await page.route(`**/api/workshop/items/${large.id}/**/close-up`, (route) =>
		route.fulfill({ json: { closeUp } })
	);
	await page.route(`**/api/workshop/items/${sounds.id}/**/close-up`, (route) => route.abort());
	const own: WorkshopPage = {
		item: large,
		versions: [{ version: FIRST_VERSION, at: DAY, notes: '', kept: true }],
		needs: [],
		favourite: false,
		people: [],
		credited: [],
		tester: false,
		reviews: { count: 0, recommended: 0, list: [] },
		issues: { open: 0, list: [] },
		hidden: false
	};
	await page.route(`**/api/workshop/items/${large.id}`, (route) => route.fulfill({ json: own }));
	await page.goto('/workshop/discover');
	const drawn = names(page, 'games').filter({ hasText: large.name });
	await expect(drawn.locator('[data-close-up="board"]')).toContainText('Baker');
	// Never an icon first, then the picture: the plain stage waits for it.
	await expect(drawn.locator('[data-cover="icon"]')).toHaveCount(0);
	const lost = names(page, 'looks').filter({ hasText: sounds.name });
	await expect(lost.locator('[data-cover="icon"] svg')).toBeVisible();

	await page.goto(`/workshop/${large.id}`);
	const slide = page.getByTestId('workshop-close-up');
	await expect(slide.locator('[data-close-up="board"]')).toContainText('Fox');
});

// How It Fits Together (plan M223; Trevor, 2026-12-31).
test('How it fits shows every kind of item and opens Search on one', async ({ page }) => {
	await page.route('**/api/workshop/items', (route) => route.fulfill({ json: { items: all } }));
	await page.goto('/workshop/discover');
	await page.getByRole('link', { name: 'How it fits' }).tap();
	await expect(page).toHaveURL(/\/workshop\/how-it-fits-together$/);
	const kinds = page.getByRole('main').locator('[data-kind]');
	await expect(kinds).toHaveCount(WORKSHOP_KINDS.length);
	const rule = page.getByRole('link', { name: 'Special rules' });
	await expect(rule).toContainText('7');
	await rule.tap();
	await expect(page).toHaveURL(/\/workshop\/search#kind=special-rule$/);
});
