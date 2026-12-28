import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/**
 * The app's top-level destinations, in the left sidebar on wide screens and the menu drawer on
 * phones and in a game (Trevor, 2026-10-16: "reached from all parts of the app").
 */
export interface NavItem {
	id: string;
	path:
		| '/'
		| '/room'
		| '/join'
		| '/history'
		| '/scripts'
		| '/library'
		| '/workshop/discover'
		| '/workshop/charts'
		| '/workshop/updates'
		| '/workshop/mine'
		| '/workshop/guide'
		| '/build-script'
		| '/build-character'
		| '/build-game'
		| '/build-background'
		| '/character-analyzer'
		| '/info-tokens'
		| '/room-map'
		| '/profile'
		| '/account'
		| '/friends'
		| '/messages'
		| '/rulings'
		| '/groups'
		| '/reports'
		| '/live-games'
		| '/game-history'
		| '/accounts'
		| '/features'
		| '/faq'
		| '/about'
		| '/credits'
		| '/changelog'
		| '/roadmap'
		| '/privacy'
		| '/terms'
		| '/ages'
		| '/security';
	label: MessageKey;
	icon: IconSlot;
}

/**
 * A destination's link. `resolve` takes one route at a time, and TypeScript checks a union of
 * routes against it only up to 25 of them, so the union is resolved here as one.
 */
export function navHref(path: MenuItem['path']): ResolvedPathname {
	return (resolve as (route: MenuItem['path']) => ResolvedPathname)(path);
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
	items: readonly MenuItem[];
}

/** The landing page, first under Play (Trevor, 2026-12-23: "A: Rail and list"). */
export const HOME_ITEM: NavItem = { id: 'home', path: '/', label: 'shell.navHome', icon: 'home' };

/**
 * Groups people ask to join, with their games, apart from Friends (plan M119; Trevor,
 * 2026-12-18: "different from the friend system").
 */
export const GROUPS_ITEM: NavItem = {
	id: 'groups',
	path: '/groups',
	label: 'shell.navGroups',
	icon: 'groups'
};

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
			{ id: 'room', path: '/room', label: 'shell.navCreateRoom', icon: 'room' },
			// Typing a room code, and the games this device is in: rooms joined as a player above games
			// it is storytelling (Trevor, 2026-10-18 and 2026-10-28). Public games are its Public tab
			// (Trevor, 2026-12-18: one screen).
			{ id: 'join', path: '/join', label: 'shell.navJoinGame', icon: 'join' }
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
			{ id: 'discover', path: '/workshop/discover', label: 'shell.navDiscover', icon: 'discover' },
			{ id: 'scripts', path: '/scripts', label: 'shell.navScripts', icon: 'search' },
			{ id: 'charts', path: '/workshop/charts', label: 'shell.navCharts', icon: 'charts' },
			{ id: 'updates', path: '/workshop/updates', label: 'shell.navUpdates', icon: 'refresh' },
			{ id: 'my-items', path: '/workshop/mine', label: 'shell.navMyItems', icon: 'publish' },
			// How to write each kind of file (Trevor, 2026-12-22, option A).
			{ id: 'file-guide', path: '/workshop/guide', label: 'shell.navFileGuide', icon: 'fileGuide' },
			// Everything the user has saved or made (Trevor, 2026-10-16).
			{ id: 'library', path: '/library', label: 'shell.navLibrary', icon: 'library' }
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
			{
				id: 'build-script',
				path: '/build-script',
				label: 'shell.navBuildScript',
				icon: 'buildScript'
			},
			{
				id: 'build-character',
				path: '/build-character',
				label: 'shell.navBuildCharacter',
				icon: 'buildCharacter'
			},
			{
				id: 'build-game',
				path: '/build-game',
				label: 'shell.navBuildMode',
				icon: 'buildMode'
			},
			// Board backgrounds made of layers (Trevor, 2026-12-25).
			{
				id: 'build-background',
				path: '/build-background',
				label: 'shell.navBuildBackground',
				icon: 'background'
			},
			// Info tokens and the Character Analyzer are made or tested here too (plan M63, Trevor
			// 2026-11-05: "characters should be moved to create", "info tokens are likely create
			// too"). The Analyzer is open to everyone (plan M45, Trevor 2026-11-04: "So not admin
			// locked").
			{ id: 'info-tokens', path: '/info-tokens', label: 'shell.navInfoTokens', icon: 'info' },
			// The room every new game starts in, laid out before a game (Trevor, 2026-12-18:
			// "you should be able to create a game space without going inside of a game", "probably
			// under creation").
			{ id: 'room-map', path: '/room-map', label: 'shell.navRoomMap', icon: 'roomMap' },
			{
				id: 'reference',
				path: '/character-analyzer',
				label: 'shell.navReference',
				icon: 'reference'
			}
		]
	}
	// No Player view (Trevor, 2026-10-19): the Storyteller has the board's Script, and a player
	// gets there from a room's join code or a shared script link.
];

/** The games played on this device, last under "You" (Trevor, 2026-10-29). */
export const HISTORY_ITEM: NavItem = {
	id: 'history',
	path: '/history',
	label: 'shell.navHistory',
	icon: 'history'
};

/**
 * The Profile, first under "You" at the end of the drawer: the player's look and words, with
 * the account behind one button on it (Trevor, 2026-12-18: Profile and Account on one page, A).
 */
export const PROFILE_ITEM: NavItem = {
	id: 'profile',
	path: '/profile',
	label: 'player.profile',
	icon: 'profile'
};

/** Messages with friends and groups, first under Social (Trevor, 2026-12-22: "its own page"). */
export const MESSAGES_ITEM: NavItem = {
	id: 'messages',
	path: '/messages',
	label: 'shell.navMessages',
	icon: 'messages'
};

/** Questions about rulings you were asked (plan M159). */
export const RULINGS_ITEM: NavItem = {
	id: 'rulings',
	path: '/rulings',
	label: 'shell.navRulings',
	icon: 'faq'
};

/** Friends (plan F1), a page of its own (Trevor, 2026-10-29: "a new friends tab"). */
export const FRIENDS_ITEM: NavItem = {
	id: 'friends',
	path: '/friends',
	label: 'shell.navFriends',
	icon: 'friends'
};

/**
 * The reports inbox, in its own "Admin" group, shown only to admin accounts (Trevor,
 * 2026-10-18); everyone else never sees it, so it is left out rather than disabled.
 */
export const REPORTS_ITEM: NavItem = {
	id: 'reports',
	path: '/reports',
	label: 'shell.navReports',
	icon: 'report'
};

/** Every open room, to watch unseen (plan J31); in the Admin group, for admins only. */
export const LIVE_GAMES_ITEM: NavItem = {
	id: 'live-games',
	path: '/live-games',
	label: 'shell.navLiveGames',
	icon: 'watchers'
};

/** Games played in live rooms on every site (Trevor, 2026-11-12); Admin group, admins only. */
export const GAME_HISTORY_ITEM: NavItem = {
	id: 'game-history',
	path: '/game-history',
	label: 'shell.navGameHistory',
	icon: 'history'
};

/** Find one account and act on it (plan S27); in the Admin group, for admins only. */
export const ACCOUNTS_ITEM: NavItem = {
	id: 'accounts',
	path: '/accounts',
	label: 'shell.navAccounts',
	icon: 'accounts'
};

/**
 * The News, Downloads, Diagnostics, Server, Team, Plans, Support, Forum, Achievements, Codes or Discord bot page's place in the menu. Their own
 * path type, since `resolve` checks a path against at most 25 routes and NavItem's paths are at that
 * limit.
 */
export interface MoreNavItem extends Omit<NavItem, 'path'> {
	path:
		| '/news'
		| '/downloads'
		| '/developers'
		| '/diagnostics'
		| '/server'
		| '/admin-log'
		| '/team'
		| '/plans'
		| '/sponsor'
		| '/forum'
		| '/achievements'
		| '/code'
		| '/codes'
		| '/discord';
}

/** Any place in the menu. */
export type MenuItem = NavItem | MoreNavItem;

/**
 * Free Forever beside Pro (Trevor, 2026-12-22): in the Alpha group until everyone may see it
 * (core/payments/plans.ts `PLANS_OPEN`), then in the App group.
 */
export const PLANS_ITEM: MoreNavItem = {
	id: 'plans',
	path: '/plans',
	label: 'plans.title',
	icon: 'support'
};

/**
 * Giving more than Pro costs (Trevor, 2026-12-24): in the Alpha group until it takes payments
 * (core/payments/support.ts `SUPPORT_OPEN`), then in the App group after Plans.
 */
export const SUPPORT_ITEM: MoreNavItem = {
	id: 'support',
	path: '/sponsor',
	label: 'support.title',
	icon: 'sponsor'
};

/**
 * Posts everyone signed in can answer (Trevor, 2026-12-23): in the Alpha group until it opens
 * (core/forum/forum.ts `FORUM_OPEN`), then last under Social.
 */
export const FORUM_ITEM: MoreNavItem = {
	id: 'forum',
	path: '/forum',
	label: 'shell.navForum',
	icon: 'forum'
};

/** What this person has earned, set by set (Trevor, 2026-12-24); in the You group, after Profile. */
export const ACHIEVEMENTS_ITEM: MoreNavItem = {
	id: 'achievements',
	path: '/achievements',
	label: 'achievements.title',
	icon: 'achievement'
};

/** Where anyone types a code from a card or an event (plan M216; Trevor, 2026-12-27); last under You. */
export const USE_CODE_ITEM: MoreNavItem = {
	id: 'use-code',
	path: '/code',
	label: 'codes.use',
	icon: 'gift'
};

/** The codes admins hand out (plan M216); in the Admin group, for admins only. */
export const CODES_ITEM: MoreNavItem = {
	id: 'codes',
	path: '/codes',
	label: 'codes.title',
	icon: 'gift'
};

/**
 * Where people add the bot that posts a group's games on Discord (Trevor, 2026-12-24, option A:
 * its own row): in the Alpha group until it opens (core/discord/open.ts), then after Groups.
 */
export const DISCORD_ITEM: MoreNavItem = {
	id: 'discord',
	path: '/discord',
	label: 'discord.title',
	icon: 'siteDiscord'
};

/** Error counts and copies of the server's data; in the Admin group, for admins only. */
export const SERVER_ITEM: MoreNavItem = {
	id: 'server',
	path: '/server',
	label: 'shell.navServer',
	icon: 'data'
};

/** What admins, their API keys and the app did, in the Admin group, for admins only. */
const ADMIN_LOG_ITEM: MoreNavItem = {
	id: 'admin-log',
	path: '/admin-log',
	label: 'shell.navAdminLog',
	icon: 'history'
};

/** Who the admins are, in the Admin group; only owners change it (Trevor, 2026-12-27). */
const TEAM_ITEM: MoreNavItem = {
	id: 'team',
	path: '/team',
	label: 'shell.navTeam',
	icon: 'protected'
};

/** Posts and videos from the admins, second under App (plan M211; Trevor, 2026-12-27). */
export const NEWS_ITEM: MoreNavItem = {
	id: 'news',
	path: '/news',
	label: 'shell.navNews',
	icon: 'news'
};

/**
 * The app's own pages, under "App" after Help: what the footer held before it went (2026-10-23).
 * Install app and the build line follow them (NavList).
 */
export const APP_ITEMS: readonly MenuItem[] = [
	{ id: 'about', path: '/about', label: 'shell.about', icon: 'about' },
	NEWS_ITEM,
	// The app on each device and the program that hosts calls (Trevor, 2026-12-25: "call it
	// Downloads").
	{ id: 'downloads', path: '/downloads', label: 'shell.navDownloads', icon: 'download' },
	// What other people's apps, scripts and sites may call (Trevor, 2026-12-26: "there should be a
	// page for it here as well").
	{ id: 'developers', path: '/developers', label: 'developers.title', icon: 'api' },
	{ id: 'changelog', path: '/changelog', label: 'shell.changelog', icon: 'notes' },
	{ id: 'roadmap', path: '/roadmap', label: 'shell.roadmap', icon: 'forward' },
	// Its own page, out of About (Trevor, 2026-10-28).
	{ id: 'credits', path: '/credits', label: 'shell.credits', icon: 'credits' }
];

/**
 * Finding your way round and reporting a problem, under "Help" (Trevor, 2026-12-26: "App section
 * is getting long"; he picked "B: Help and Legal tiles").
 */
export const HELP_ITEMS: readonly MenuItem[] = [
	// Every part of the app, shown in a demo game (plan M95, Trevor 2026-12-16).
	{ id: 'features', path: '/features', label: 'shell.navFeatures', icon: 'preview' },
	// Short answers for someone new (Trevor, 2026-12-22: its own page, option A).
	{ id: 'faq', path: '/faq', label: 'shell.faq', icon: 'faq' },
	// The details for a problem report, their own page out of About (Trevor, 2026-12-26: "under app
	// as a new page").
	{ id: 'diagnostics', path: '/diagnostics', label: 'errors.diag.title', icon: 'diagnostics' }
];

/** The terms, the rules and what's kept, under "Legal" at the end of the rail (the same pick). */
export const LEGAL_ITEMS: readonly MenuItem[] = [
	{ id: 'privacy', path: '/privacy', label: 'shell.privacy', icon: 'lock' },
	{ id: 'terms', path: '/terms', label: 'shell.terms', icon: 'glossary' },
	// Every age rule in one place (Trevor, 2026-12-22: its own page, option A).
	{ id: 'ages', path: '/ages', label: 'shell.ages', icon: 'players' },
	// How the app is kept secure and the rules it works to (Trevor, 2026-12-22).
	{ id: 'security', path: '/security', label: 'shell.security', icon: 'protected' }
];

/**
 * The menu's rail, a line between its groups: where you play and make things, then other
 * people, you, help, the app and the legal pages, then, apart, Admin and Alpha for admins (Trevor,
 * 2026-12-25) or Moderate for moderators (Trevor, 2026-12-27). A page not `open` to everyone yet is
 * under Alpha, apart from the admins' own tools (Trevor, 2026-12-28): once it opens, Plans and
 * Support move to App, and Discord bot (after Groups) and Forum to Social. Alpha leaves the rail
 * when nothing is waiting to open.
 */
export function menuGroups(
	role: 'admin' | 'moderator' | undefined,
	open: { plans: boolean; support: boolean; forum: boolean; discord: boolean }
): NavSection[][] {
	const unopened = [
		...(open.plans ? [] : [PLANS_ITEM]),
		...(open.support ? [] : [SUPPORT_ITEM]),
		...(open.forum ? [] : [FORUM_ITEM]),
		...(open.discord ? [] : [DISCORD_ITEM])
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
					...(open.discord ? [DISCORD_ITEM] : []),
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
			{ id: 'legal', label: 'shell.navSectionLegal', icon: 'lock', items: LEGAL_ITEMS }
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

/** The section a page is in; Play for one the menu doesn't list (a game, a shared link). */
export function sectionOf(groups: readonly NavSection[][], pathname: string): NavSection['id'] {
	const section = groups
		.flat()
		.find((each) => each.items.some((item) => isCurrent(item, pathname)));
	if (section) return section.id;
	// An item's own page is no row of the menu, but it is the Workshop's.
	if (pathname.startsWith('/workshop/')) return 'workshop';
	// Nor is a table being sorted into a game, which the Game designer opens next.
	return pathname === '/import-table' ? 'build' : 'games';
}

/** The item a page belongs to: its own path or anything under it. */
export function isCurrent(item: Pick<MenuItem, 'path'>, pathname: string): boolean {
	if (item.path === '/') return pathname === '/';
	return pathname === item.path || pathname.startsWith(`${item.path}/`);
}
