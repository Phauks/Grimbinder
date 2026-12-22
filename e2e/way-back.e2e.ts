import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { expectWayBack } from './shell.ts';
import { expectNothingCovered } from './occlusion.ts';
import { chooseScript } from './new-game.ts';

// Every screen has a way back to where it came from (Trevor, 2026-10-26): the hamburger on the
// app's screens, a game screen's own Back or the start flow's Back bar. Checked on the phone
// and tablet, where no sidebar shows. A new route fails the first test until it is listed here.
// Each screen is also checked for anything covered at rest (e2e/occlusion.ts, Trevor,
// 2026-11-06: "stuff being covered up"), so a new screen is checked for that too.

/** A route under src/routes with a page, as SvelteKit writes it, e.g. `/towns/[groupId]/draw`. */
function routes(dir = 'src/routes'): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return routes(path);
		if (entry.name !== '+page.svelte') return [];
		return ['/' + relative('src/routes', dir).split(sep).join('/')].map((r) =>
			r === '/' ? r : r.replace(/\/$/, '')
		);
	});
}

/** Opened with made-up ids: each of these draws its page (and its hamburger) for any id. */
const ANY_ID: Record<string, string> = {
	'/campaigns/[campaignId]': '/campaigns/none',
	'/groups/[code]': '/groups/ABCD2345',
	'/join/[code]': '/join/000000',
	'/live-games/[code]': '/live-games/000000',
	'/public-games/[code]': '/public-games/000000',
	'/scheduled/[id]': '/scheduled/aaaaaaaaaa',
	'/recap/[id]': '/recap/none',
	'/room-map/[id]': '/room-map/none',
	'/town/[code]': '/town/000000',
	'/towns/[groupId]': '/towns/none',
	'/towns/[groupId]/draw': '/towns/none/draw',
	'/towns/[groupId]/review': '/towns/none/review',
	'/u/[username]': '/u/nobody',
	'/workshop/[id]': '/workshop/aaaaaaaaaa',
	'/workshop/categories/[game]': '/workshop/categories/werewolf',
	'/workshop/categories/[game]/[kind]': '/workshop/categories/werewolf/script'
};

/** A game's screens, opened on a real game (the start flow's own Back needs one). */
const GAME = ['', '/deal', '/draw', '/extras', '/players', '/room', '/setup'];

/** Pages that are not screens: each opens another and is gone. */
const NOT_SCREENS: Record<string, string> = {
	'/character-lab': 'opens the Character Analyzer, where the Character Lab is now',
	'/reference': 'opens the Character Analyzer, its new name',
	'/diagnostics': 'opens About with Advanced open',
	'/settings': 'opens the Settings dialog over Home, which ✕ closes'
};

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

/** Routes with no parameters, each opened as it is. */
const plain = routes().filter((r) => !r.includes('[') && !NOT_SCREENS[r]);

for (const path of plain) {
	test(`${path} has a way back`, async ({ page }) => {
		await page.goto(path);
		await expectWayBack(page);
		// Spikes are throwaway experiments, not screens anyone uses.
		if (!path.startsWith('/spikes/')) await expectNothingCovered(page, undefined, known(path));
	});
}

for (const [route, path] of Object.entries(ANY_ID)) {
	test(`${route} has a way back`, async ({ page }) => {
		await page.goto(path);
		await expectWayBack(page);
		await expectNothingCovered(page, undefined, known(route));
	});
}

async function startGame(page: Page): Promise<string> {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	return new URL(page.url()).pathname.replace(/\/setup$/, '');
}

test("a game's screens each have a way back", async ({ page }) => {
	const game = await startGame(page);
	// The browser's own "leave this page?" may ask as page.goto leaves a screen.
	page.on('dialog', (dialog) => void dialog.accept());
	for (const path of GAME) {
		await page.goto(game + path);
		await expectWayBack(page);
		await expectNothingCovered(page, undefined, known(`/game/[gameId]${path}`));
	}
});
