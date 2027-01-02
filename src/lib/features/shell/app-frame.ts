import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { leaveWithoutAsking } from '#lib/features/shell/shell.ts';
import {
	APP_ITEMS,
	EVENTS_ITEM,
	FORUM_ITEM,
	FRIENDS_ITEM,
	GROUPS_ITEM,
	HELP_ITEMS,
	HISTORY_ITEM,
	LEGAL_ITEMS,
	MESSAGES_ITEM,
	NAV_SECTIONS,
	navHref,
	PROFILE_ITEM,
	RULINGS_ITEM,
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
	{ gameId: string; view?: PaneView | 'board' } | { page: FramePage | NavItem['path'] };

/** A page a frame may show: the menu's, or a page one of them opens. */
export type FramePage = NavItem['path'] | SubPage;

/** New game, with the chosen game's page open on one of its tabs (`tabIn`, modes/game-tab.ts). */
type NewGameTab = '/new-game#settings' | '/new-game#script' | '/new-game#rules';

/** A page that is not in the menu but opens from one that is: Profile's Account, its API keys and its webhooks, the Room's New game, My items' numbers, Discover's Categories and How It Fits Together, the Library's Import for a Tabletop Simulator table. Achievements and Use a Code are in the menu, but past what NavItem's paths hold. */
export type SubPage =
	| '/account'
	| '/account/api-keys'
	| '/account/webhooks'
	| '/new-game'
	| NewGameTab
	| '/achievements'
	| '/use-a-code'
	| '/import-table'
	| '/import-table/scripts'
	| '/settings/notifications'
	| '/workshop/categories'
	| '/workshop/how-it-fits-together'
	| '/workshop/my-items/your-statistics';
const SUB_PAGES: readonly SubPage[] = [
	'/account',
	'/account/api-keys',
	'/account/webhooks',
	'/new-game',
	'/new-game#settings',
	'/new-game#script',
	'/new-game#rules',
	'/achievements',
	'/use-a-code',
	'/import-table',
	'/import-table/scripts',
	'/settings/notifications',
	'/workshop/categories',
	'/workshop/how-it-fits-together',
	'/workshop/my-items/your-statistics'
];

/** A frame page's address. */
export function pagePath(to: FramePage | NavItem['path']): string {
	switch (to) {
		case '/account/api-keys':
			return resolve('/account/api-keys');
		case '/account/webhooks':
			return resolve('/account/webhooks');
		case '/achievements':
			return resolve('/achievements');
		case '/use-a-code':
			return resolve('/use-a-code');
		case '/import-table':
			return resolve('/import-table');
		case '/import-table/scripts':
			return resolve('/import-table/scripts');
		case '/new-game':
			return resolve('/new-game');
		case '/new-game#settings':
		case '/new-game#script':
		case '/new-game#rules':
			return resolve('/new-game') + to.slice(to.indexOf('#'));
		case '/settings/notifications':
			return resolve('/settings/notifications');
		case '/workshop/categories':
			return resolve('/workshop/categories');
		case '/workshop/how-it-fits-together':
			return resolve('/workshop/how-it-fits-together');
		case '/workshop/my-items/your-statistics':
			return resolve('/workshop/my-items/your-statistics');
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
		EVENTS_ITEM,
		HISTORY_ITEM,
		...APP_ITEMS,
		...HELP_ITEMS,
		...LEGAL_ITEMS
	].map((item) => item.path as string)
).union(new Set(SUB_PAGES));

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
