/**
 * Links to a player's own pages on other sites, such as their channel (Trevor, 2026-12-23:
 * "Allow users to add links to other websites like social media and YouTube, very useful if
 * streamers for example"). A person gives only the address: the site's name is read from it, so
 * a link can never say it goes somewhere it doesn't. Nothing here asks the other site anything.
 */

/** Sites known by name, each with its own mark (`ui/icons/catalogue.ts`). */
export type LinkSite =
	| 'youtube'
	| 'twitch'
	| 'tiktok'
	| 'instagram'
	| 'x'
	| 'bluesky'
	| 'discord'
	| 'facebook'
	| 'reddit'
	| 'patreon'
	| 'github';

interface KnownSite {
	name: string;
	hosts: readonly string[];
	/**
	 * What of the address after `?` names the page. The rest is dropped: it says who shared the
	 * link, or sends the reader on to another site.
	 */
	keep?: readonly string[];
}

export const LINK_SITES: Readonly<Record<LinkSite, KnownSite>> = {
	youtube: { name: 'YouTube', hosts: ['youtube.com', 'youtu.be'], keep: ['v', 'list'] },
	twitch: { name: 'Twitch', hosts: ['twitch.tv'] },
	tiktok: { name: 'TikTok', hosts: ['tiktok.com'] },
	instagram: { name: 'Instagram', hosts: ['instagram.com'] },
	x: { name: 'X', hosts: ['x.com', 'twitter.com'] },
	bluesky: { name: 'Bluesky', hosts: ['bsky.app'] },
	discord: { name: 'Discord', hosts: ['discord.gg', 'discord.com'] },
	facebook: { name: 'Facebook', hosts: ['facebook.com'], keep: ['id'] },
	reddit: { name: 'Reddit', hosts: ['reddit.com'] },
	patreon: { name: 'Patreon', hosts: ['patreon.com'] },
	github: { name: 'GitHub', hosts: ['github.com'] }
};

/** The most links a profile holds. */
export const MAX_LINKS = 5;
/** The longest address kept. */
export const MAX_LINK_LENGTH = 200;

/** A checked link's address, always https. */
export type ProfileLink = `https://${string}`;

function siteOf(host: string): LinkSite | undefined {
	return (Object.keys(LINK_SITES) as LinkSite[]).find((site) =>
		// The host itself or a part of it, never one that only ends in the same letters.
		LINK_SITES[site].hosts.some((known) => host === known || host.endsWith(`.${known}`))
	);
}

/**
 * The link an address makes, or undefined for one that isn't a page on a named site over https:
 * no other scheme, no user name or password, no port, no bare network address. An address typed
 * without a scheme is taken as https.
 */
export function parseLink(raw: unknown): ProfileLink | undefined {
	if (typeof raw !== 'string') return undefined;
	const text = raw.trim();
	if (!text || text.length > MAX_LINK_LENGTH * 2) return undefined;
	let url: URL;
	try {
		url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
	} catch {
		return undefined;
	}
	if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
	const host = url.hostname;
	// A site's name ends in letters, or in "xn--" and more for other alphabets; an IP never does.
	if (!/^(?:[a-z0-9_-]+\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(host)) return undefined;
	const site = siteOf(host);
	if (site) {
		const keep = LINK_SITES[site].keep ?? [];
		for (const key of [...url.searchParams.keys()])
			if (!keep.includes(key)) url.searchParams.delete(key);
		url.hash = '';
	}
	const link = url.href as ProfileLink;
	return link.length <= MAX_LINK_LENGTH ? link : undefined;
}

/** Links as kept or sent; one that fails the check is dropped, as are repeats and extras. */
export function parseLinks(raw: unknown): ProfileLink[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const links: ProfileLink[] = [];
	for (const item of raw) {
		if (links.length >= MAX_LINKS) break;
		const link = parseLink(item);
		if (link && !links.includes(link)) links.push(link);
	}
	return links.length ? links : undefined;
}

/** What a link shows: its site when it is a known one, and where it really goes. */
export interface LinkFacts {
	site?: LinkSite;
	/** The site's own host, as it is; other alphabets stay in their "xn--" form. */
	host: string;
	/** The address without `https://`, `www.` and an empty path. */
	address: string;
}

export function linkFacts(link: ProfileLink): LinkFacts {
	const url = new URL(link);
	const host = url.hostname.replace(/^www\./, '');
	const site = siteOf(url.hostname);
	const path = url.pathname === '/' ? '' : url.pathname.replace(/\/$/, '');
	return { ...(site ? { site } : {}), host, address: `${host}${path}${url.search}${url.hash}` };
}
