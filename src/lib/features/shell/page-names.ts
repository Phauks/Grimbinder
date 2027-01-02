import type { PlainMessageKey } from '#lib/i18n/catalog.ts';

/**
 * Every page with a fixed address, and its one name (Trevor, 2026-12-28: "Make sure header names
 * for pages matches the URL and the left-sidebar name. And build functionality to not allow
 * deviation"). The name is the page's heading, its browser tab and its row in the menu, and its
 * address is the name in lower case with hyphens: "Support Us" is at `/support-us`.
 *
 * `Page` takes its heading from here and `nav.ts` its labels, so none of the three can be worded
 * apart. page-names.test.ts fails on an address that doesn't spell its name, and on a new page
 * that is neither here nor in its list of pages named by what they show.
 */
export const PAGE_NAMES = {
	'/room': 'room.lobby.title',
	'/join-game': 'shell.navJoinGame',
	'/new-game': 'setup.newGame',
	'/room-vote': 'room.scriptVote.page',
	'/open-table': 'open-table.title',
	'/import-table/scripts': 'table-import.scripts',
	'/workshop/discover': 'workshop.discover.title',
	'/workshop/search': 'scripts.heading',
	'/workshop/charts': 'workshop.charts.title',
	'/workshop/updates': 'workshop.updates.title',
	'/workshop/my-items': 'workshop.mine.title',
	'/workshop/my-items/your-statistics': 'workshop.numbers.title',
	'/workshop/how-it-fits-together': 'workshop.fits.title',
	'/workshop/categories': 'workshop.categories.title',
	'/workshop/file-guide': 'workshop.guide.title',
	'/library': 'shell.navLibrary',
	'/library/languages': 'languages.title',
	'/script-builder': 'script-builder.heading',
	'/character-builder': 'character-builder.heading',
	'/game-designer': 'modes.builder.heading',
	'/background-builder': 'background-builder.title',
	'/laurel-builder': 'laurel-builder.title',
	'/info-tokens': 'info-tokens.title',
	'/spaces': 'room.rooms.title',
	'/character-analyzer': 'reference.title',
	'/messages': 'messages.title',
	'/friends': 'friends.title',
	'/groups': 'groups.title',
	'/events': 'events.title',
	'/extensions': 'extensions.title',
	'/extensions/discord': 'extensions.discord',
	'/extensions/twitch': 'extensions.twitch',
	'/extensions/obs-studio': 'extensions.obs',
	'/extensions/tabletop-simulator': 'extensions.tabletop',
	'/extensions/your-own-app': 'extensions.own',
	'/rulings': 'rulings.title',
	'/forum': 'forum.title',
	'/profile': 'player.profile',
	'/achievements': 'achievements.title',
	'/history': 'history.title',
	'/use-a-code': 'codes.use',
	'/your-gift': 'plans.open.title',
	'/account': 'account.title',
	'/account/api-keys': 'api-keys.title',
	'/account/webhooks': 'webhooks.title',
	'/sign-in': 'account.switch.signIn',
	'/recordings': 'voice.recordings.title',
	'/features': 'showcase.title',
	'/faq': 'shell.faq',
	'/diagnostics': 'errors.diag.title',
	'/plans': 'plans.title',
	'/support-us': 'support.title',
	'/about': 'shell.about',
	'/news': 'news.title',
	'/contribute': 'contribute.title',
	'/downloads': 'shell.navDownloads',
	'/downloads/older-versions': 'downloads.older',
	'/developer-api': 'developers.title',
	'/changelog': 'shell.changelog',
	'/roadmap': 'shell.roadmap',
	'/credits': 'shell.credits',
	'/credits/pictures-and-fonts': 'shell.creditsArt',
	'/credits/voice-and-video': 'shell.creditsVoice',
	'/credits/code': 'shell.creditsCode',
	'/privacy': 'shell.privacy',
	'/terms': 'shell.terms',
	'/age-requirements': 'shell.ages',
	'/security-and-rules': 'shell.security',
	'/reports': 'shell.navReports',
	'/live-games': 'room.liveGames.title',
	'/game-history': 'room.gameHistory.title',
	'/accounts': 'account.admin.title',
	'/codes': 'codes.title',
	'/codes/new-code': 'codes.new',
	'/surveys': 'surveys.title',
	'/surveys/new-survey': 'surveys.new',
	'/server': 'server.title',
	'/team': 'team.title',
	'/admin-log': 'admin-log.title'
} as const satisfies Record<`/${string}`, PlainMessageKey>;

/** The address of a page named here. */
export type NamedPage = keyof typeof PAGE_NAMES;

/**
 * The name of the page at `route` (its route id), or undefined for a page named by what it
 * shows, such as a script or a person's profile.
 */
export function pageName(route: string | null | undefined): PlainMessageKey | undefined {
	return route && Object.hasOwn(PAGE_NAMES, route) ? PAGE_NAMES[route as NamedPage] : undefined;
}
