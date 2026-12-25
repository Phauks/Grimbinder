import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { leaveWithoutAsking } from '#lib/features/shell/shell.ts';
import {
	APP_ITEMS,
	FORUM_ITEM,
	FRIENDS_ITEM,
	GROUPS_ITEM,
	HISTORY_ITEM,
	MESSAGES_ITEM,
	NAV_SECTIONS,
	navHref,
	PROFILE_ITEM,
	RULINGS_ITEM,
	type MenuItem,
	type NavItem
} from '#lib/features/shell/nav.ts';
import {
	PANE_VIEWS,
	paneRequest,
	sidePane,
	type PaneView
} from '#lib/features/room/side-pane.svelte.ts';

/**
 * The app inside a frame on another page of the app: the Character Analyzer's game (plan
 * M37) and the Features page's demo (plan M95). The page around it asks the frame, with a
 * message, to open a game (and turn its pane to one view) or one of the menu's pages, inside
 * the app already running there, instead of loading the whole app again (load timing,
 * 2026-11-06: a fresh frame took about half a second of a 0.67 s load). The frame's app says
 * when it is listening.
 */
const OPEN = 'grimbinder:lab-open';
const READY = 'grimbinder:lab-ready';

/**
 * Where the frame goes: a game's board, with its pane turned to `view` (`board` closes a
 * phone's sheet), or a page of the menu.
 */
export type FrameTarget =
	{ gameId: string; view?: PaneView | 'board' } | { page: FramePage | MenuItem['path'] };

/** A page a frame may show: the menu's, a game's own screen, or a page one of them opens. */
export type FramePage = NavItem['path'] | GamePage | SubPage;

/** A game's own screen that is not in the menu: a word, election or party game's, which New game opens. */
export type GamePage =
	| '/imposter'
	| '/crossed-wires'
	| '/spyfall'
	| '/insider'
	| '/werewords'
	| '/fake-artist'
	| '/heads-up'
	| '/fools-gold'
	| '/crooked-council'
	| '/dry-county'
	| '/two-rooms'
	| '/one-night'
	| '/cheese-thief';
const GAME_PAGES: readonly GamePage[] = [
	'/imposter',
	'/crossed-wires',
	'/spyfall',
	'/insider',
	'/werewords',
	'/fake-artist',
	'/heads-up',
	'/fools-gold',
	'/crooked-council',
	'/dry-county',
	'/two-rooms',
	'/one-night',
	'/cheese-thief'
];

/** A page that is not in the menu but opens from one that is: Profile's Account and its API keys, the Room's New game. Achievements is in the menu, but past what NavItem's paths hold. */
export type SubPage = '/account' | '/account/api-keys' | '/new' | '/achievements';
const SUB_PAGES: readonly SubPage[] = ['/account', '/account/api-keys', '/new', '/achievements'];

/** A frame page's address. */
export function pagePath(to: FramePage | MenuItem['path']): string {
	switch (to) {
		case '/account/api-keys':
			return resolve('/account/api-keys');
		case '/achievements':
			return resolve('/achievements');
		case '/new':
			return resolve('/new');
		case '/imposter':
			return resolve('/imposter');
		case '/crossed-wires':
			return resolve('/crossed-wires');
		case '/spyfall':
			return resolve('/spyfall');
		case '/insider':
			return resolve('/insider');
		case '/werewords':
			return resolve('/werewords');
		case '/fake-artist':
			return resolve('/fake-artist');
		case '/heads-up':
			return resolve('/heads-up');
		case '/fools-gold':
			return resolve('/fools-gold');
		case '/crooked-council':
			return resolve('/crooked-council');
		case '/dry-county':
			return resolve('/dry-county');
		case '/two-rooms':
			return resolve('/two-rooms');
		case '/one-night':
			return resolve('/one-night');
		case '/cheese-thief':
			return resolve('/cheese-thief');
		default:
			return navHref(to);
	}
}

/** A game id as the app makes them: letters, digits and hyphens only. */
const GAME_ID = /^[\w-]+$/;

const VIEWS: readonly string[] = Object.values(PANE_VIEWS).flat();

/** The pages a frame may be sent to: the menu's own, never any other address. */
const PAGES: ReadonlySet<string> = new Set(
	[
		...NAV_SECTIONS.flatMap((s) => s.items),
		// The menu's Social and You sections, whose items stand on their own in nav.ts.
		PROFILE_ITEM,
		MESSAGES_ITEM,
		RULINGS_ITEM,
		FORUM_ITEM,
		FRIENDS_ITEM,
		GROUPS_ITEM,
		HISTORY_ITEM,
		...APP_ITEMS
	].map((item) => item.path as string)
)
	.union(new Set(GAME_PAGES))
	.union(new Set(SUB_PAGES));

/** Whether a frame opens `path` when asked; it does nothing for any other address. */
export const opensInFrame = (path: string): boolean => PAGES.has(path);

const fromThisApp = (event: MessageEvent, from: Window | null | undefined) =>
	event.origin === location.origin && !!from && event.source === from;

/** The target a message names, if it is one this app may open. */
function targetOf(data: unknown): FrameTarget | undefined {
	const message = data as { type?: unknown; gameId?: unknown; view?: unknown; page?: unknown };
	if (message?.type !== OPEN) return undefined;
	if (typeof message.page === 'string')
		return opensInFrame(message.page) ? { page: message.page as FramePage } : undefined;
	if (typeof message.gameId !== 'string' || !GAME_ID.test(message.gameId)) return undefined;
	const view = message.view;
	if (view !== undefined && view !== 'board' && !(typeof view === 'string' && VIEWS.includes(view)))
		return undefined;
	return { gameId: message.gameId, ...(view ? { view: view as PaneView | 'board' } : {}) };
}

/** Turns the board's pane: a view, or back to the board. */
function turnPane(view: PaneView | 'board' | undefined): void {
	if (!view) return;
	if (view === 'board') {
		sidePane.turnTo('day');
		sidePane.hide();
	} else sidePane.show(view);
}

/** Opens a target in this app, without the leave-game question (the page around it chose). */
function open(target: FrameTarget): void {
	if ('page' in target) {
		const path = pagePath(target.page);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- pagePath resolves it
		leaveWithoutAsking(() => void goto(path, { replaceState: true }));
		return;
	}
	const to = resolve('/game/[gameId]', { gameId: target.gameId });
	paneRequest.ask(target.gameId, () => turnPane(target.view));
	if (page.url.pathname !== to) leaveWithoutAsking(() => void goto(to, { replaceState: true }));
}

/**
 * In a frame, opens what the page around it names. Only messages from the parent page of this
 * same app are taken, and only ever to a game's board or a page of the menu. Returns the
 * cleanup.
 */
export function followLabFrame(): () => void {
	if (window.parent === window) return () => {};
	const onMessage = (event: MessageEvent) => {
		if (!fromThisApp(event, window.parent)) return;
		const target = targetOf(event.data);
		if (target) open(target);
	};
	window.addEventListener('message', onMessage);
	window.parent.postMessage({ type: READY }, location.origin);
	return () => window.removeEventListener('message', onMessage);
}

/** Asks the app in `frame` to open `target`. */
export function openInLabFrame(frame: Window, target: FrameTarget): void {
	frame.postMessage({ type: OPEN, ...target }, location.origin);
}

/** Calls `ready` each time the app in `frame()` starts listening; returns the cleanup. */
export function onLabFrameReady(frame: () => Window | null | undefined, ready: () => void) {
	const onMessage = (event: MessageEvent) => {
		if (fromThisApp(event, frame()) && (event.data as { type?: unknown })?.type === READY) ready();
	};
	window.addEventListener('message', onMessage);
	return () => window.removeEventListener('message', onMessage);
}
