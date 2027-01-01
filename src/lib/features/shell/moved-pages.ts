/**
 * Every address a page has had, and where it is now. Links already shared, printed, emailed or
 * saved keep working, so an entry is never removed. A page that is renamed gets a line here.
 */
export const MOVED_PAGES: Readonly<Record<string, string>> = {
	'/scripts': '/workshop/search',
	'/workshop/mine': '/workshop/my-items',
	'/workshop/mine/numbers': '/workshop/my-items/your-statistics',
	'/workshop/guide': '/workshop/file-guide',
	'/build-script': '/script-builder',
	'/build-character': '/character-builder',
	'/build-game': '/game-designer',
	'/build-mode': '/game-designer',
	'/build-background': '/background-builder',
	'/room-map': '/spaces',
	'/rooms': '/spaces',
	'/join': '/join-game',
	'/new': '/new-game',
	'/code': '/use-a-code',
	'/codes/new': '/codes/new-code',
	'/sponsor': '/support-us',
	'/discord': '/extensions/discord',
	'/discord-bot': '/extensions/discord',
	'/security': '/security-and-rules',
	'/ages': '/age-requirements',
	'/stream-setup': '/extensions/obs-studio',
	'/set-up-obs': '/extensions/obs-studio',
	'/downloads/older': '/downloads/older-versions',
	'/table': '/open-table',
	'/vote': '/room-vote',
	'/games': '/join-game',
	'/previous-games': '/history',
	'/reference': '/character-analyzer',
	'/character-lab': '/character-analyzer',
	'/developers': '/developer-api',
	// Its page and Ko-fi link went (Trevor, 2026-12-23).
	'/support': '/about'
};

/** Old addresses whose pages under them moved too. `/join/<code>` stays where it is. */
const WITH_PAGES_UNDER = ['/workshop/guide', '/room-map', '/rooms', '/developers'];

/** Where the page at `pathname` is now; undefined when it hasn't moved. */
export function movedPage(pathname: string): string | undefined {
	const path = pathname.replace(/(?<=.)\/$/, '');
	if (Object.hasOwn(MOVED_PAGES, path)) return MOVED_PAGES[path];
	const parent = WITH_PAGES_UNDER.find((each) => path.startsWith(`${each}/`));
	return parent && `${MOVED_PAGES[parent]}${path.slice(parent.length)}`;
}

/**
 * Before the app reads its address: an old one becomes the page's own, in place, with its query
 * and its hash (which holds shared scripts and codes).
 */
export function openMovedPage(): void {
	const to = movedPage(location.pathname);
	if (to) history.replaceState(history.state, '', `${to}${location.search}${location.hash}`);
}
