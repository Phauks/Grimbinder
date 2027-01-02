import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { PAGE_NAMES, type NamedPage } from './page-names.ts';

/**
 * The app's top-level destinations, in the left sidebar on wide screens and the menu drawer on
 * phones and in a game (Trevor, 2026-10-16: "reached from all parts of the app").
 */
export interface NavItem {
	id: string;
	path: NamedPage | '/';
	/** The page's name (page-names.ts), which `place` fills in: a row can't be worded apart. */
	label: MessageKey;
	icon: IconSlot;
}

/** A row of the menu for the page at `path`, under the page's own name. */
function place(id: string, path: NamedPage, icon: IconSlot): NavItem {
	return { id, path, label: PAGE_NAMES[path], icon };
}

/**
 * A destination's link. `resolve` takes one route at a time, and TypeScript checks a union of
 * routes against it only up to 25 of them, so the union is resolved here as one.
 */
export function navHref(path: NavItem['path']): ResolvedPathname {
	return (resolve as (route: NavItem['path']) => ResolvedPathname)(path);
}

/** A labelled group of destinations (Trevor, 2026-10-16: games, then pre-game preparation). */
export interface NavSection {
	id:
		| 'games'
		| 'workshop'
		| 'build'
		| 'social'
		| 'you'
		| 'help'
		| 'app'
		| 'legal'
		| 'admin'
		| 'alpha'
		| 'moderate';
	label: MessageKey;
	/** Its icon on the menu's rail. */
	icon: IconSlot;
	items: readonly NavItem[];
}

/** The landing page, first under Play (Trevor, 2026-12-23: "A: Rail and list"). */
export const HOME_ITEM: NavItem = { id: 'home', path: '/', label: 'shell.navHome', icon: 'home' };

/**
 * Groups people ask to join, with their games, apart from Friends (plan M119; Trevor,
 * 2026-12-18: "different from the friend system").
 */
export const GROUPS_ITEM: NavItem = place('groups', '/groups', 'groups');

export const NAV_SECTIONS: readonly NavSection[] = [
	{
		id: 'games',
		label: 'shell.navSectionGames',
		icon: 'resume',
		items: [
			HOME_ITEM,
			// The Room, where people gather before the game is chosen (Trevor, 2026-12-22), named for
			// what it makes rather than New game (Trevor, 2026-12-25: "Allow creating a room with no
			// game set").
			place('room', '/room', 'room'),
			// Typing a room code, and the games this device is in: rooms joined as a player above games
			// it is storytelling (Trevor, 2026-10-18 and 2026-10-28). Public games are its Public tab
			// (Trevor, 2026-12-18: one screen).
			place('join', '/join-game', 'join')
			// Groups is under Social (Trevor, 2026-12-25), and History under You (2026-10-29).
		]
	},
	{
		// The Workshop's own section, where Prepare was (Trevor, 2026-12-18, option A: one row
		// each for Search, Charts, Updates and My items, then the Library).
		id: 'workshop',
		label: 'shell.navSectionWorkshop',
		icon: 'publish',
		items: [
			// Suggestions for anyone who doesn't know what to look for, in Categories' place (Trevor,
			// 2026-12-26, picked "A: Front page"); Categories opens from there.
			place('discover', '/workshop/discover', 'discover'),
			place('scripts', '/workshop/search', 'search'),
			place('charts', '/workshop/charts', 'charts'),
			place('updates', '/workshop/updates', 'refresh'),
			place('my-items', '/workshop/my-items', 'publish'),
			// How to write each kind of file (Trevor, 2026-12-22, option A).
			place('file-guide', '/workshop/file-guide', 'fileGuide'),
			// Everything the user has saved or made (Trevor, 2026-10-16).
			place('library', '/library', 'library')
		]
	},
	{
		// The builders in their own section, apart from the Workshop (Trevor, 2026-10-31: "we have a
		// lot of builders, we should separate that into a Builder Section"), headed Create
		// (Trevor, 2026-11-01).
		id: 'build',
		label: 'shell.navSectionCreate',
		icon: 'buildScript',
		items: [
			place('build-script', '/script-builder', 'buildScript'),
			place('build-character', '/character-builder', 'buildCharacter'),
			place('build-game', '/game-designer', 'buildMode'),
			// Board backgrounds made of layers (Trevor, 2026-12-25).
			place('build-background', '/background-builder', 'background'),
			// Laurels made of layers and drawn shapes (plan M245, Trevor 2027-01-01).
			place('build-laurel', '/laurel-builder', 'laurel'),
			// Info tokens and the Character Analyzer are made or tested here too (plan M63, Trevor
			// 2026-11-05: "characters should be moved to create", "info tokens are likely create
			// too"). The Analyzer is open to everyone (plan M45, Trevor 2026-11-04: "So not admin
			// locked").
			place('info-tokens', '/info-tokens', 'info'),
			// The room every new game starts in, laid out before a game (Trevor, 2026-12-18:
			// "you should be able to create a game space without going inside of a game", "probably
			// under creation").
			place('room-map', '/spaces', 'roomMap'),
			place('reference', '/character-analyzer', 'reference')
		]
	}
	// No Player view (Trevor, 2026-10-19): the Storyteller has the board's Script, and a player
	// gets there from a room's join code or a shared script link.
];

/** The games played on this device, last under "You" (Trevor, 2026-10-29). */
export const HISTORY_ITEM: NavItem = place('history', '/history', 'history');

/**
 * The Profile, first under "You" at the end of the drawer: the player's look and words, with
 * the account behind one button on it (Trevor, 2026-12-18: Profile and Account on one page, A).
 */
export const PROFILE_ITEM: NavItem = place('profile', '/profile', 'profile');

/** Messages with friends and groups, first under Social (Trevor, 2026-12-22: "its own page"). */
export const MESSAGES_ITEM: NavItem = place('messages', '/messages', 'messages');

/** Questions about rulings you were asked (plan M159). */
export const RULINGS_ITEM: NavItem = place('rulings', '/rulings', 'faq');

/** Friends (plan F1), a page of its own (Trevor, 2026-10-29: "a new friends tab"). */
export const FRIENDS_ITEM: NavItem = place('friends', '/friends', 'friends');

/**
 * The reports inbox, in its own "Admin" group, shown only to admin accounts (Trevor,
 * 2026-10-18); everyone else never sees it, so it is left out rather than disabled.
 */
export const REPORTS_ITEM: NavItem = place('reports', '/reports', 'report');

/** Every open room, to watch unseen (plan J31); in the Admin group, for admins only. */
export const LIVE_GAMES_ITEM: NavItem = place('live-games', '/live-games', 'watchers');

/** Games played in live rooms on every site (Trevor, 2026-11-12); Admin group, admins only. */
export const GAME_HISTORY_ITEM: NavItem = place('game-history', '/game-history', 'history');

/** Find one account and act on it (plan S27); in the Admin group, for admins only. */
export const ACCOUNTS_ITEM: NavItem = place('accounts', '/accounts', 'accounts');

/**
 * Free Forever beside Pro (Trevor, 2026-12-22): in the Alpha group until everyone may see it
 * (core/payments/plans.ts `PLANS_OPEN`), then in the App group.
 */
export const PLANS_ITEM: NavItem = place('plans', '/plans', 'support');

/**
 * Giving more than Pro costs (Trevor, 2026-12-24): in the Alpha group until it takes payments
 * (core/payments/support.ts `SUPPORT_OPEN`), then in the App group after Plans.
 */
export const SUPPORT_ITEM: NavItem = place('support', '/support-us', 'sponsor');

/**
 * Posts everyone signed in can answer (Trevor, 2026-12-23): in the Alpha group until it opens
 * (core/forum/forum.ts `FORUM_OPEN`), then last under Social.
 */
export const FORUM_ITEM: NavItem = place('forum', '/forum', 'forum');

/** What this person has earned, set by set (Trevor, 2026-12-24); in the You group, after Profile. */
export const ACHIEVEMENTS_ITEM: NavItem = place('achievements', '/achievements', 'achievement');

/** Where anyone types a code from a card or an event (plan M216; Trevor, 2026-12-27); last under You. */
export const USE_CODE_ITEM: NavItem = place('use-code', '/use-a-code', 'gift');

/** The codes admins hand out (plan M216); in the Admin group, for admins only. */
export const CODES_ITEM: NavItem = place('codes', '/codes', 'gift');
/** The surveys admins build (plan M222); after Codes. */
export const SURVEYS_ITEM: NavItem = place('surveys', '/surveys', 'feedback');

/** Error counts and copies of the server's data; in the Admin group, for admins only. */
export const SERVER_ITEM: NavItem = place('server', '/server', 'data');

/** What admins, their API keys and the app did, in the Admin group, for admins only. */
const ADMIN_LOG_ITEM: NavItem = place('admin-log', '/admin-log', 'history');

/** Who the admins are, in the Admin group; only owners change it (Trevor, 2026-12-27). */
const TEAM_ITEM: NavItem = place('team', '/team', 'protected');

/** Conventions and other events people run (plan M229; Trevor, 2026-12-31), under Social. */
export const EVENTS_ITEM: NavItem = place('events', '/events', 'events');

/** Posts and videos from the admins, second under App (plan M211; Trevor, 2026-12-27). */
export const NEWS_ITEM: NavItem = place('news', '/news', 'news');

/** What is coming, under App; no row while it has no entries (nav-rows.ts). */
export const ROADMAP_ITEM: NavItem = place('roadmap', '/roadmap', 'forward');

/**
 * The app's own pages, under "App" after Help: what the footer held before it went (2026-10-23).
 * Install app and the build line follow them (NavList).
 */
export const APP_ITEMS: readonly NavItem[] = [
	place('about', '/about', 'about'),
	NEWS_ITEM,
	// Roles to apply for and ways to help (plan M220; Trevor, 2026-12-28).
	place('contribute', '/contribute', 'sponsor'),
	// The app on each device and the program that hosts calls (Trevor, 2026-12-25: "call it
	// Downloads").
	place('downloads', '/downloads', 'download'),
	// The other services the app works with, out of Social (Trevor, 2027-01-01: "Extensions should
	// be moved under app").
	place('extensions', '/extensions', 'extensions'),
	// What other people's apps, scripts and sites may call (Trevor, 2026-12-26: "there should be a
	// page for it here as well").
	place('developers', '/developer-api', 'api'),
	place('changelog', '/changelog', 'notes'),
	ROADMAP_ITEM,
	// Its own page, out of About (Trevor, 2026-10-28).
	place('credits', '/credits', 'credits')
];

/**
 * Finding your way round and reporting a problem, under "Help" (Trevor, 2026-12-26: "App section
 * is getting long"; he picked "B: Help and Legal tiles").
 */
export const HELP_ITEMS: readonly NavItem[] = [
	// Every part of the app, shown in a demo game (plan M95, Trevor 2026-12-16).
	place('features', '/features', 'preview'),
	// Short answers for someone new (Trevor, 2026-12-22: its own page, option A).
	place('faq', '/faq', 'faq'),
	// The details for a problem report, their own page out of About (Trevor, 2026-12-26: "under app
	// as a new page").
	place('diagnostics', '/diagnostics', 'diagnostics')
];

/** The terms, the rules and what's kept, under "Legal" at the end of the rail (the same pick). */
export const LEGAL_ITEMS: readonly NavItem[] = [
	place('privacy', '/privacy', 'lock'),
	place('terms', '/terms', 'glossary'),
	// Every age rule in one place (Trevor, 2026-12-22: its own page, option A).
	place('ages', '/age-requirements', 'players'),
	// How the app is kept secure and the rules it works to (Trevor, 2026-12-22).
	place('security', '/security-and-rules', 'protected')
];

/**
 * The menu's rail, a line between its groups: where you play and make things, then other
 * people, you, help, the app and the legal pages, then, apart, Admin and Alpha for admins (Trevor,
 * 2026-12-25) or Moderate for moderators (Trevor, 2026-12-27). A page not `open` to everyone yet is
 * under Alpha, apart from the admins' own tools (Trevor, 2026-12-28): once it opens, Plans and
 * Support move to App, and Forum to Social. Alpha leaves the rail
 * when nothing is waiting to open.
 */
export function menuGroups(
	role: 'admin' | 'moderator' | undefined,
	open: { plans: boolean; support: boolean; forum: boolean }
): NavSection[][] {
	const unopened = [
		...(open.plans ? [] : [PLANS_ITEM]),
		...(open.support ? [] : [SUPPORT_ITEM]),
		...(open.forum ? [] : [FORUM_ITEM])
	];
	const alpha: NavSection[] = unopened.length
		? [{ id: 'alpha', label: 'shell.navSectionAlpha', icon: 'alpha', items: unopened }]
		: [];
	return [
		[...NAV_SECTIONS],
		[
			{
				// Everything about talking with other people (Trevor, 2026-12-25: "basically a
				// communications area"), so one tile counts all that waits from them.
				id: 'social',
				label: 'shell.navSectionSocial',
				icon: 'forum',
				items: [
					MESSAGES_ITEM,
					FRIENDS_ITEM,
					GROUPS_ITEM,
					EVENTS_ITEM,
					RULINGS_ITEM,
					...(open.forum ? [FORUM_ITEM] : [])
				]
			},
			{
				id: 'you',
				label: 'shell.navSectionYou',
				icon: 'profile',
				items: [PROFILE_ITEM, ACHIEVEMENTS_ITEM, HISTORY_ITEM, USE_CODE_ITEM]
			},
			{ id: 'help', label: 'shell.navSectionHelp', icon: 'faq', items: HELP_ITEMS },
			{
				id: 'app',
				label: 'shell.navSectionApp',
				icon: 'info',
				items: [
					...(open.plans ? [PLANS_ITEM] : []),
					...(open.support ? [SUPPORT_ITEM] : []),
					...APP_ITEMS
				]
			},
			{ id: 'legal', label: 'shell.navSectionLegal', icon: 'legal', items: LEGAL_ITEMS }
		],
		...(role === 'moderator'
			? [
					[
						{
							id: 'moderate' as const,
							label: 'shell.navSectionModerate' as const,
							icon: 'protected' as const,
							items: [REPORTS_ITEM]
						}
					]
				]
			: []),
		...(role === 'admin'
			? [
					[
						{
							id: 'admin' as const,
							label: 'shell.navSectionAdmin' as const,
							icon: 'protected' as const,
							items: [
								REPORTS_ITEM,
								LIVE_GAMES_ITEM,
								GAME_HISTORY_ITEM,
								ACCOUNTS_ITEM,
								CODES_ITEM,
								SURVEYS_ITEM,
								SERVER_ITEM,
								TEAM_ITEM,
								ADMIN_LOG_ITEM
							]
						},
						...alpha
					]
				]
			: [])
	];
}

/** The section a page belongs to; none for one that is in no section (a game, Settings). */
export function placeOf(groups: readonly NavSection[][], pathname: string): NavSection | undefined {
	const sections = groups.flat();
	const listed = sections.find((each) => each.items.some((item) => isCurrent(item, pathname)));
	if (listed) return listed;
	const named = (id: NavSection['id']) => sections.find((each) => each.id === id);
	// An item's own page is no row of the menu, but it is the Workshop's.
	if (pathname.startsWith('/workshop/')) return named('workshop');
	// Nor is a table being sorted into a game, which the Game designer opens next, or its scripts.
	if (/^\/import-table(\/|$)/.test(pathname)) return named('build');
	return pathname === '/new-game' ? named('games') : undefined;
}

/** The section the menu opens on: the page's own, else Play. */
export function sectionOf(groups: readonly NavSection[][], pathname: string): NavSection['id'] {
	return placeOf(groups, pathname)?.id ?? 'games';
}

/** A room's own link, `/join/<code>`, keeps its short address and is still Join Game's. */
const ALSO_UNDER: Partial<Record<NavItem['path'], string>> = { '/join-game': '/join/' };

/** The item a page belongs to: its own path or anything under it. */
export function isCurrent(item: Pick<NavItem, 'path'>, pathname: string): boolean {
	if (item.path === '/') return pathname === '/';
	const also = ALSO_UNDER[item.path];
	if (also && pathname.startsWith(also)) return true;
	return pathname === item.path || pathname.startsWith(`${item.path}/`);
}
