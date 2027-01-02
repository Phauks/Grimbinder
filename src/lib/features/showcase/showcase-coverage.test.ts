import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { opensInFrame } from '#lib/features/shell/app-frame.ts';
import { showcase as en } from '#lib/i18n/messages/en/showcase.ts';
import { PANE_VIEWS } from '#lib/features/room/side-pane.svelte.ts';
import { searchShowcase, SHOWCASE_GROUPS, spotOf } from './showcase-items.ts';

/**
 * The Features page keeps up with the app (Trevor, 2026-12-16: "when a feature is added, we
 * remember and will add functionality here"). Every page of the app and every view of the
 * game's pane is either a row on the Features page (game-features.ts, other-features.ts) or listed below with
 * why not, so a new page or view fails here until someone decides.
 */

/** A route under src/routes with a page, as SvelteKit writes it, e.g. `/towns/[groupId]/draw`. */
function routes(dir = 'src/routes'): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return routes(path);
		if (entry.name !== '+page.svelte') return [];
		const route = '/' + relative('src/routes', dir).split(sep).join('/');
		return [route === '/' ? route : route.replace(/\/$/, '')];
	});
}

/** Pages that are no feature to show: each with why. */
const NOT_FEATURES: Record<string, string> = {
	'/': 'Home, where every visit starts',
	'/features': 'the Features page itself',
	'/credits': 'about the app, not a feature of it',
	'/credits/pictures-and-fonts': 'about the app, not a feature of it',
	'/credits/voice-and-video': 'about the app, not a feature of it',
	'/credits/code': 'about the app, not a feature of it',
	'/plans': 'about the app, not a feature of it',
	'/your-gift': 'Pro someone bought you, opened from its link; Plans sells it',
	'/support-us': 'about the app, not a feature of it',
	'/changelog': 'about the app, not a feature of it',
	'/roadmap': 'about the app, not a feature of it',
	'/privacy': 'about the app, not a feature of it',
	'/sign-in': 'opened by whatever needs an account',
	'/age-requirements': 'about the app, not a feature of it',
	'/security-and-rules': 'about the app, not a feature of it',
	'/settings': 'opens the Settings dialog; the game pane shows Theme and Sounds',
	'/reports': 'admins only',
	'/live-games': 'admins only',
	'/live-games/[code]': 'admins only',
	'/game-history': 'admins only',
	'/stream': 'what viewers of a stream see, opened from its link; Stream a game is shown',
	'/extensions/obs-studio': 'one of the Extensions, which are shown; Stream a game is shown too',
	'/extensions/tabletop-simulator': 'one of the Extensions, which are shown',
	'/extensions/your-own-app': 'one of the Extensions, which are shown',
	'/accounts': 'admins only',
	'/codes': 'admins only',
	'/codes/new-code': 'admins only',
	'/surveys': 'admins only',
	'/surveys/new-survey': 'admins only',
	'/surveys/[id]': 'admins only',
	'/developer-api/[call]': 'one call, opened from the API page, which is shown',
	'/server': 'admins only',
	'/admin-log': 'admins only',
	'/team': 'admins only',
	'/extensions/discord': 'admins only until it opens (DISCORD_BOT_OPEN), then a row',
	'/extensions/twitch': 'admins only until it opens (TWITCH_OPEN), then a row',
	'/downloads/older-versions': 'older files, opened from Downloads, which is shown',
	'/events/[id]': 'one event, opened from Events, which is shown',
	'/news/[id]': 'one post, opened from News, which is shown',
	'/forum/[n]': 'one post, opened from the Forum, which is shown',
	'/forum/request/[id]': 'a request kept private, opened from the Forum, which is shown',
	'/join/[code]': "a room's link; Join game is shown",
	'/public-games/[code]': "a listed game's page; Join game's Public tab is shown",
	'/one-night/[game]': 'a one night game from the Workshop, which is shown',
	'/word-games/[game]': 'a secret word game from the Workshop, which is shown',
	'/question-games/[game]': 'a secret word game of questions from the Workshop, which is shown',
	'/place-games/[game]': 'a secret word game of places from the Workshop, which is shown',
	'/bluff-games/[game]': 'a game of made-up answers from the Workshop, which is shown',
	'/quick-games/[game]': 'a quick guessing game from the Workshop, which is shown',
	'/trick-games/[game]': 'a trick-taking card game from the Workshop, which is shown',
	'/two-rooms/[game]': 'a game of two rooms from the Workshop, which is shown',
	'/elections/[game]': 'an election game from the Workshop, which is shown',
	'/scheduled/[id]': "a scheduled game's page; Join game's Coming up is shown",
	'/groups/[code]': "one group's page, opened from Groups; Groups is shown",
	'/u/[username]': "someone's profile; Account is shown",
	'/library/languages': 'one Library item’s words, opened from it; its row opens the Library',
	'/workshop/[id]': 'one Workshop item, opened from its link; Search is shown',
	'/workshop/file-guide/[kind]': 'one kind in the File guide, which is shown',
	'/workshop/categories/[game]': 'one game in Categories, which is shown',
	'/workshop/categories/[game]/[kind]': 'one kind in Categories, which is shown',
	'/spaces/[id]': "one space's page, opened from its card; Spaces is shown",
	'/play': "a player's own screen, in a room; Your own screen shows how to get there",
	'/open-table': "a room's open table; its row shows where the Room opens it",
	'/room-vote': "a room's vote; Room vote shows where it starts",
	'/town/[code]': "a room's town; Public Town shows where it opens",
	'/towns/[groupId]': 'needs two games side by side; Several towns shows where they start',
	'/towns/[groupId]/draw': 'needs two games side by side; Several towns is shown',
	'/towns/[groupId]/review': 'needs two games side by side; Several towns is shown',
	'/campaigns/[campaignId]': 'needs a campaign under way; Campaigns shows where one starts',
	'/recap/[id]': 'a shared link; Game recap shows the finished game it is made from',
	'/recordings': 'Your recordings, opened from Call; Recording games is shown there',
	'/recordings/[id]': 'one recording, opened from Your recordings; Recording games is shown'
};

/**
 * Features the page doesn't show yet: a to-do list. It only shrinks: a new feature gets its
 * row on the Features page, never a line here.
 */
const NOT_SHOWN_TODO: Record<string, string> = {
	'/game/[gameId]/setup': 'the start flow (the demo game is past it)',
	'/game/[gameId]/players': 'the start flow (the demo game is past it)',
	'/game/[gameId]/deal': 'the start flow (the demo game is past it)',
	'/game/[gameId]/draw': 'the start flow (the demo game is past it)',
	'/game/[gameId]/extras': 'the start flow (the demo game is past it)',
	'/game/[gameId]/room': 'the start flow (the demo game is past it)'
};

const items = SHOWCASE_GROUPS.flatMap((g) => g.items);
const shownPages = new Set(items.flatMap((i) => ('page' in i.target ? [i.target.page] : [])));
/** Without the tab a page is opened on, as in `/new-game#script`. */
const pathsOf = (pages: Iterable<string>) => [...pages].map((p) => p.split('#')[0]);
const shownViews = new Set(items.flatMap((i) => ('demo' in i.target ? [i.target.view] : [])));
/** The demo game's board is the game's own page. */
const shownRoutes = new Set<string>([
	...pathsOf(shownPages),
	...(shownViews.has('board') ? ['/game/[gameId]'] : [])
]);
const listed = (key: string) => key in NOT_FEATURES || key in NOT_SHOWN_TODO;

describe('the Features page keeps up with the app', () => {
	const all = routes();
	const views = Object.values(PANE_VIEWS).flat();

	it('shows every page, or says why not', () => {
		const missing = all.filter((r) => !shownRoutes.has(r) && !listed(r));
		expect(missing, 'add a row to game-features.ts or other-features.ts for each new page').toEqual(
			[]
		);
	});

	it("shows every view of the game's pane, or says why not", () => {
		const missing = views.filter((v) => !shownViews.has(v) && !listed(`pane:${v}`));
		expect(
			missing,
			'add a row to game-features.ts or other-features.ts for each new pane view'
		).toEqual([]);
	});

	it('lists nothing that is gone or already shown', () => {
		const known = new Set([...all, ...views.map((v) => `pane:${v}`)]);
		const stale = [...Object.keys(NOT_FEATURES), ...Object.keys(NOT_SHOWN_TODO)].filter(
			(key) =>
				!known.has(key) ||
				shownRoutes.has(key) ||
				(key.startsWith('pane:') && shownViews.has(key.slice(5) as never))
		);
		expect(stale, 'take these off the lists in this file').toEqual([]);
	});

	it('shows only pages its frame will open', () => {
		// A page the frame doesn't take leaves the last one showing, with no error.
		expect([...shownPages].filter((p) => !opensInFrame(p))).toEqual([]);
	});

	it('shows only pages that exist', () => {
		expect(pathsOf(shownPages).filter((p) => !all.includes(p))).toEqual([]);
	});

	it('rings only what the app still has', () => {
		// A renamed test id would leave a feature with no ring, and no error.
		const source = readdirSync('src', { recursive: true, encoding: 'utf8' })
			.filter((file) => file.endsWith('.svelte') && !file.includes('test-support'))
			.map((file) => readFileSync(join('src', file), 'utf8'))
			.join('\n');
		const ids = items.flatMap((i) =>
			[...(spotOf(i) ?? '').matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1])
		);
		expect(ids.length).toBeGreaterThan(0);
		expect(ids.filter((id) => !source.includes(`testid="${id}"`))).toEqual([]);
	});
});

describe('the Features page', () => {
	it('lists each feature once', () => {
		const ids = items.map((i) => i.id);
		expect(ids.filter((id, at) => ids.indexOf(id) !== at)).toEqual([]);
	});

	it('finds features by name first, then by their words', () => {
		const say = (key: string) => (en as Record<string, string>)[key];
		const found = searchShowcase('  VOTE ', say).map((i) => i.id);
		expect(found.slice(0, 3)).toEqual(['votes', 'phone-votes', 'room-vote']);
		expect(found).toContain('day');
		expect(searchShowcase('timer day', say).map((i) => i.id)).toContain('day-timer');
		expect(searchShowcase('zzzz', say)).toEqual([]);
		expect(searchShowcase('  ', say)).toEqual([]);
	});
});
