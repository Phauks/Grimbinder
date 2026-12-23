import { LINK_SITES, type LinkFacts, type LinkSite } from '#lib/core/profile/links.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

const ICONS: Readonly<Record<LinkSite, IconSlot>> = {
	youtube: 'siteYoutube',
	twitch: 'siteTwitch',
	tiktok: 'siteTiktok',
	instagram: 'siteInstagram',
	x: 'siteX',
	bluesky: 'siteBluesky',
	discord: 'siteDiscord',
	facebook: 'siteFacebook',
	reddit: 'siteReddit',
	patreon: 'sitePatreon',
	github: 'siteGithub'
};

/** A link's mark: its site's own, or a globe for any other. */
export const linkIcon = ({ site }: LinkFacts): IconSlot => (site ? ICONS[site] : 'website');

/** A link's name: its site's, or "Website" for any other. */
export const linkName = ({ site }: LinkFacts): string =>
	site ? LINK_SITES[site].name : t('player.links.website');
