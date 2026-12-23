import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PANE_VIEWS } from '#lib/features/room/side-pane.svelte.ts';
import { SHOWCASE_GROUPS } from './showcase-items.ts';

/**
 * The Features page keeps up with the app (Trevor, 2026-12-16: "when a feature is added, we
 * remember and will add functionality here"). Every page of the app and every view of the
 * game's pane is either a row on the Features page (showcase-items.ts) or listed below with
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
	'/faq': 'about the app, not a feature of it',
	'/credits': 'about the app, not a feature of it',
	'/plans': 'about the app, not a feature of it',
	'/changelog': 'about the app, not a feature of it',
	'/roadmap': 'about the app, not a feature of it',
	'/privacy': 'about the app, not a feature of it',
	'/terms': 'about the app, not a feature of it',
	'/ages': 'about the app, not a feature of it',
	'/security': 'about the app, not a feature of it',
	'/character-lab': 'opens the Character Analyzer, which is shown',
	'/reference': 'opens the Character Analyzer, which is shown',
	'/diagnostics': 'opens About with Advanced open',
	'/settings': 'opens the Settings dialog; the game pane shows Theme and Sounds',
	'/reports': 'admins only',
	'/live-games': 'admins only',
	'/live-games/[code]': 'admins only',
	'/game-history': 'admins only',
	'/test-room': 'admins only',
	'/accounts': 'admins only',
	'/server': 'admins only',
	'/forum': 'admins only until it opens (FORUM_OPEN), then a row',
	'/forum/[n]': 'one post, opened from the Forum',
	'/join/[code]': "a room's link; Join game is shown",
	'/public-games/[code]': "a listed game's page; Join game's Public tab is shown",
	'/one-night/[game]':
		'a one night game from the Workshop; One Night, Cheese Thief and the Workshop are shown',
	'/word-games/[game]':
		'a secret word game from the Workshop; Imposter, Undercover and the Workshop are shown',
	'/question-games/[game]':
		'a secret word game of questions from the Workshop; Insider, Werewords and the Workshop are shown',
	'/place-games/[game]':
		'a secret word game of places from the Workshop; Spyfall and the Workshop are shown',
	'/bluff-games/[game]':
		'a game of made-up answers from the Workshop; Sounds Fishy and the Workshop are shown',
	'/quick-games/[game]':
		'a quick guessing game from the Workshop; Heads Up! and the Workshop are shown',
	'/two-rooms/[game]':
		'a game of two rooms from the Workshop; Two Rooms and a Boom and the Workshop are shown',
	'/elections/[game]':
		'an election game from the Workshop; Crooked Council, Dry County and the Workshop are shown',
	'/scheduled/[id]': "a scheduled game's page; Join game's Coming up is shown",
	'/groups/[code]': "one group's page, opened from Groups; Groups is shown",
	'/u/[username]': "someone's profile; Account is shown",
	'/workshop/[id]': 'one Workshop item, opened from its link; Search is shown',
	'/workshop/guide/[kind]': 'one kind in the File guide, which is shown',
	'/workshop/categories/[game]': 'one game in Categories, which is shown',
	'/workshop/categories/[game]/[kind]': 'one kind in Categories, which is shown',
	'/room-map/[id]': "one room's page, opened from its card; Rooms is shown",
	'/recordings': 'recording games, on test builds only until it goes public',
	'/recordings/[id]': 'recording games, on test builds only until it goes public'
};

/**
 * Features the page doesn't show yet: a to-do list. It only shrinks: a new feature gets its
 * row on the Features page, never a line here.
 */
const NOT_SHOWN_TODO: Record<string, string> = {
	'/play': 'the player view',
	'/vote': 'voting on the next script',
	'/town/[code]': 'a game with no Storyteller',
	'/towns/[groupId]': 'game modes with several towns',
	'/towns/[groupId]/draw': 'game modes with several towns',
	'/towns/[groupId]/review': 'game modes with several towns',
	'/campaigns/[campaignId]': 'campaigns',
	'/recap/[id]': "a game's recap",
	'/game/[gameId]/setup': 'the start flow (the demo game is past it)',
	'/game/[gameId]/players': 'the start flow (the demo game is past it)',
	'/game/[gameId]/deal': 'the start flow (the demo game is past it)',
	'/game/[gameId]/draw': 'the start flow (the demo game is past it)',
	'/game/[gameId]/extras': 'the start flow (the demo game is past it)',
	'/game/[gameId]/room': 'the start flow (the demo game is past it)',
	'pane:session': "the pane's Session view (late players before the game starts)"
};

const items = SHOWCASE_GROUPS.flatMap((g) => g.items);
const shownPages = new Set(items.flatMap((i) => ('page' in i.target ? [i.target.page] : [])));
const shownViews = new Set(items.flatMap((i) => ('demo' in i.target ? [i.target.view] : [])));
/** The demo game's board is the game's own page. */
const shownRoutes = new Set<string>([
	...shownPages,
	...(shownViews.has('board') ? ['/game/[gameId]'] : [])
]);
const listed = (key: string) => key in NOT_FEATURES || key in NOT_SHOWN_TODO;

describe('the Features page keeps up with the app', () => {
	const all = routes();
	const views = Object.values(PANE_VIEWS).flat();

	it('shows every page, or says why not', () => {
		const missing = all.filter((r) => !shownRoutes.has(r) && !listed(r));
		expect(missing, 'add a row to showcase-items.ts for each new page').toEqual([]);
	});

	it("shows every view of the game's pane, or says why not", () => {
		const missing = views.filter((v) => !shownViews.has(v) && !listed(`pane:${v}`));
		expect(missing, 'add a row to showcase-items.ts for each new pane view').toEqual([]);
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

	it('shows only pages that exist', () => {
		expect([...shownPages].filter((p) => !all.includes(p))).toEqual([]);
	});
});
