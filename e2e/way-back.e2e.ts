import { expect, test, type Page } from '@playwright/test';
import { expectWayBack } from './shell.ts';
import { expectNothingCovered } from './occlusion.ts';
import { expectAccessible } from './accessible.ts';
import { chooseScript } from './new-game.ts';
import { NOT_SCREENS, plainRoutes, routes } from './routes.ts';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { PAGE_NAMES, type NamedPage } from '../src/lib/features/shell/page-names.ts';
import { en } from '../src/lib/i18n/messages/en.ts';

// Every screen has a way back to where it came from (Trevor, 2026-10-26): the hamburger on the
// app's screens, a game screen's own Back or the start flow's Back bar. Checked on the phone
// and tablet, where no sidebar shows. A new route fails the first test until it is listed here.
// Each screen is also checked for anything covered at rest (e2e/occlusion.ts, Trevor,
// 2026-11-06: "stuff being covered up"), so a new screen is checked for that too,
// and for what e2e/accessible.ts can tell of the accessibility guidelines.

// Each screen's words come with its own code (wording-by-module.ts). A key the build could not find
// loads the rest of the wording late and logs this, so no screen may.
const missed: string[] = [];
test.beforeEach(({ page }) => {
	missed.length = 0;
	page.on('console', (message) => {
		if (message.text().startsWith('No module of this screen names this wording'))
			missed.push(message.text());
	});
});
test.afterEach(() => expect(missed).toEqual([]));

/** Opened with made-up ids: each of these draws its page (and its hamburger) for any id. */
const ANY_ID: Record<string, string> = {
	'/campaigns/[campaignId]': '/campaigns/none',
	'/developer-api/[call]': '/developer-api/open-games',
	'/events/[id]': '/events/none',
	'/news/[id]': '/news/none',
	'/forum/[n]': '/forum/1',
	'/forum/request/[id]': '/forum/request/1',
	'/groups/[code]': '/groups/ABCD2345',
	'/join/[code]': '/join/000000',
	'/live-games/[code]': '/live-games/000000',
	'/public-games/[code]': '/public-games/000000',
	'/elections/[game]': '/elections/my-quests',
	'/one-night/[game]': '/one-night/my-night',
	'/word-games/[game]': '/word-games/my-words',
	'/question-games/[game]': '/question-games/my-questions',
	'/place-games/[game]': '/place-games/my-places',
	'/bluff-games/[game]': '/bluff-games/my-answers',
	'/quick-games/[game]': '/quick-games/my-words',
	'/trick-games/[game]': '/trick-games/my-cards',
	'/two-rooms/[game]': '/two-rooms/my-rooms',
	'/scheduled/[id]': '/scheduled/aaaaaaaaaa',
	'/surveys/[id]': '/surveys/none',
	'/recap/[id]': '/recap/none',
	'/recordings/[id]': '/recordings/none',
	'/spaces/[id]': '/spaces/none',
	'/town/[code]': '/town/000000',
	'/towns/[groupId]': '/towns/none',
	'/towns/[groupId]/draw': '/towns/none/draw',
	'/towns/[groupId]/review': '/towns/none/review',
	'/u/[username]': '/u/nobody',
	'/workshop/[id]': '/workshop/aaaaaaaaaa',
	'/workshop/categories/[game]': '/workshop/categories/botc',
	'/workshop/categories/[game]/[kind]': '/workshop/categories/botc/script',
	'/workshop/file-guide/[kind]': '/workshop/file-guide/game'
};

/** A game's screens, opened on a real game (the start flow's own Back needs one). */
const GAME = ['', '/deal', '/draw', '/extras', '/players', '/room', '/setup'];

test('every route is checked for a way back', () => {
	const listed = new Set([
		...Object.keys(ANY_ID),
		...Object.keys(NOT_SCREENS),
		...GAME.map((path) => `/game/[gameId]${path}`)
	]);
	const unlisted = routes().filter((r) => r.includes('[') && !listed.has(r));
	expect(unlisted, 'list each new route with parameters in way-back.e2e.ts').toEqual([]);
});

/**
 * Found covered and not fixed yet, by route and then by the phone or tablet project, exactly
 * as the check reports them. Fix one, take it off: the check fails until the list matches.
 */
const KNOWN_COVERED: Record<string, Record<string, string[]>> = {
	// The reminder bank's handle sits over New token (also in nothing-covered.e2e.ts).
	'/game/[gameId]': {
		phone: ['<button.new-token> "New token" covered by <button.handle> "Every reminder"']
	}
};
const known = (route: string) => KNOWN_COVERED[route]?.[test.info().project.name] ?? [];

/**
 * The heading and the tab say the page's one name (page-names.ts), as the menu's row does. A page
 * that needs an account is covered by Sign In for someone signed out, which names the tab while it
 * does, so the heading read is the one of the page underneath.
 */
async function expectItsName(page: Page, route: string) {
	if (!(route in PAGE_NAMES)) return;
	const name = en[PAGE_NAMES[route as NamedPage]] as string;
	// By tag: a game screen may open under a dialog, which hides it from roles.
	await expect(page.locator('.app-main > .current h1')).toHaveText(name);
	const signIn = en[PAGE_NAMES['/sign-in']];
	await expect(page).toHaveTitle(new RegExp(`^(${name}|${signIn}) · ${APP_NAME}$`));
}

for (const path of plainRoutes()) {
	test(`${path} has a way back`, async ({ page }) => {
		await page.goto(path);
		await expectWayBack(page);
		await expectItsName(page, path);
		await expectNothingCovered(page, undefined, known(path));
		await expectAccessible(page);
	});
}

for (const [route, path] of Object.entries(ANY_ID)) {
	test(`${route} has a way back`, async ({ page }) => {
		await page.goto(path);
		await expectWayBack(page);
		await expectNothingCovered(page, undefined, known(route));
		await expectAccessible(page);
	});
}

async function startGame(page: Page): Promise<string> {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	return new URL(page.url()).pathname.replace(/\/setup$/, '');
}

test('an old address opens the page where it is now, with its hash', async ({ page }) => {
	await page.goto('/room-map');
	await expect(page).toHaveURL(/\/spaces$/);
	await page.goto('/scripts#kind=theme');
	await expect(page).toHaveURL(/\/workshop\/search#kind=theme$/);
	await expectItsName(page, '/workshop/search');
	// And a page with no name of its own isn't left under the last one's.
	await page.goto('/workshop/guide/game');
	await expect(page).toHaveURL(/\/workshop\/file-guide\/game$/);
});

test("a game's screens each have a way back", async ({ page }) => {
	const game = await startGame(page);
	// The browser's own "leave this page?" may ask as page.goto leaves a screen.
	page.on('dialog', (dialog) => void dialog.accept());
	for (const path of GAME) {
		await page.goto(game + path);
		await expectWayBack(page);
		await expectNothingCovered(page, undefined, known(`/game/[gameId]${path}`));
		await expectAccessible(page);
	}
});
