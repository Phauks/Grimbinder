/**
 * Links that files people share point at (a game mode's sources and authors, a script's
 * almanac): only https pages, shown with the site they are on, so a link's words can't hide
 * where it goes (Workshop security review W7, 2026-12-18).
 */

/** An outside page and the site it is on. */
export interface OutsideLink {
	href: string;
	/** The site's name as the address bar shows it, without `www.` (`example.com`). */
	host: string;
}

/**
 * `url` as an outside link, or undefined when it isn't an https address. The host is the one
 * the browser will visit, so a look-alike name in other letters shows as its `xn--` form.
 */
export function outsideLink(url: unknown): OutsideLink | undefined {
	if (typeof url !== 'string') return undefined;
	const parsed = URL.parse(url.trim());
	if (!parsed || parsed.protocol !== 'https:' || !parsed.hostname) return undefined;
	return { href: parsed.href, host: parsed.hostname.replace(/^www\./, '') };
}

const fold = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Whether a link's words already say its site, so the site isn't shown twice: "example.com",
 * "www.example.com" or "Example" for `example.com`.
 */
export function namesItsHost(title: string, link: OutsideLink): boolean {
	const words = fold(title.trim().replace(/^www\./i, ''));
	const site = fold(link.host.split('.').slice(0, -1).join('.'));
	return words === fold(link.host) || (site !== '' && words === site);
}
