import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { PAGE_NAMES } from '#lib/features/shell/page-names.ts';

/**
 * The other services the app works with (plan M227; Trevor, 2026-12-31: "make that a general
 * extensions page"). We make these and they change no game's rules, which is what sets them apart
 * from the Workshop's items. A new one is an entry here, its page in page-names.ts and under
 * `routes/extensions`, and its settings in ExtensionsPage.
 */
export interface Extension {
	id: 'discord' | 'twitch' | 'obs' | 'tabletop' | 'own';
	path: Extract<keyof typeof PAGE_NAMES, `/extensions/${string}`>;
	/** Its page's name, so the list and the page can't be worded apart. */
	name: PlainMessageKey;
	line: PlainMessageKey;
	icon: IconSlot;
}

const entry = (
	id: Extension['id'],
	path: Extension['path'],
	line: PlainMessageKey,
	icon: IconSlot
): Extension => ({ id, path, name: PAGE_NAMES[path], line, icon });

const DISCORD = entry('discord', '/extensions/discord', 'extensions.discord.line', 'siteDiscord');
const TWITCH = entry('twitch', '/extensions/twitch', 'extensions.twitch.line', 'siteTwitch');
const OPEN = [
	entry('obs', '/extensions/obs-studio', 'extensions.obs.line', 'stream'),
	entry('tabletop', '/extensions/tabletop-simulator', 'extensions.tabletop.line', 'random'),
	entry('own', '/extensions/your-own-app', 'extensions.own.line', 'api')
];

/** The ones this person can use: some are for admins alone until they open (core/discord, core/twitch). */
export function extensionsFor(open: { discord: boolean; twitch: boolean }): readonly Extension[] {
	return [...(open.discord ? [DISCORD] : []), ...(open.twitch ? [TWITCH] : []), ...OPEN];
}
