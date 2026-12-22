/**
 * The link to a room's call held on Discord instead of here (Trevor, 2026-12-22, picked "Call on
 * Discord"). Every phone in the room gets it as a button, so only Discord's own addresses are
 * taken, and only an invite or a channel: never any other site, port or page.
 */
const HOSTS: readonly string[] = [
	'discord.gg',
	'discord.com',
	'www.discord.com',
	'ptb.discord.com',
	'canary.discord.com',
	'discordapp.com'
];
/** `discord.gg/<code>`, `discord.com/invite/<code>`, `discord.com/channels/<server or @me>/<channel>`. */
const INVITE = /^\/[\w-]{2,64}\/?$/;
const PAGE = /^\/(?:invite\/[\w-]{2,64}|channels\/(?:@me|\d{5,25})\/\d{5,25})\/?$/;
const MAX_LINK = 300;

/** `raw` as a safe link to a Discord invite or channel, typed with or without https; else none. */
export function discordLink(raw: unknown): `https://${string}` | undefined {
	if (typeof raw !== 'string' || raw.length > MAX_LINK) return undefined;
	const text = raw.trim();
	let url: URL;
	try {
		url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
	} catch {
		return undefined;
	}
	if (url.protocol !== 'https:' || url.port || url.username || url.password) return undefined;
	if (!HOSTS.includes(url.hostname)) return undefined;
	const ok = (url.hostname === 'discord.gg' ? INVITE : PAGE).test(url.pathname);
	return ok ? `https://${url.hostname}${url.pathname}` : undefined;
}
