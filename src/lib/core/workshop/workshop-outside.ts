/**
 * What the Workshop's own items say about the world outside the app (Trevor, 2026-12-27: "Doesn't
 * the name itself come from the workshop item converter?", "Isn't script links also a workshop
 * item?"): what other makers' games are called, from the converters that read their scripts, and
 * how the script sites' links read, from the connectors. So the app names neither itself.
 */
import type { ConnectorFields } from '#lib/core/connectors/connector-search.ts';
import { readConnectorFile } from '#lib/core/connectors/connector-file.ts';
import { linkedScript, type SiteScriptRef } from '#lib/core/connectors/connector-open.ts';
import { readConverterFile } from '#lib/core/converters/converter-file.ts';
import { WORKSHOP_API } from './workshop.ts';

export const WORKSHOP_OUTSIDE_API = `${WORKSHOP_API}/outside`;

/** The most converters and connectors read, the most downloaded first. */
export const MAX_OUTSIDE = 100;

/** A game that isn't in the Workshop, though items there are for it. */
export interface OutsideGame {
	id: string;
	name: string;
}

/** What a listed connector says about its site's links, whether or not a Library has it. */
export interface OutsideSite {
	/** Its Workshop item. */
	item: string;
	name: string;
	fields: ConnectorFields;
	versions?: true;
	open?: string;
	/** A former host, whose links still go around. */
	formerly?: string;
}

export interface WorkshopOutside {
	games: OutsideGame[];
	sites: OutsideSite[];
}

/** The game a converter reads scripts of, when it is filed under that game. */
export function gameOfConverter(file: unknown, filedUnder: string | null): OutsideGame | undefined {
	const read = readConverterFile(file);
	if (!read.ok || !read.converter.fromId || read.converter.fromId !== filedUnder) return undefined;
	return { id: read.converter.fromId, name: read.converter.from };
}

const bareHost = (address: string): string => new URL(address).hostname.replace(/^www\./, '');

/**
 * How a connector's site's links read; undefined when nothing on it can be opened by a link, or
 * its scripts' pages are on another site, whose links aren't its to open.
 */
export function siteOfConnector(item: string, raw: unknown): OutsideSite | undefined {
	const read = readConnectorFile(raw);
	if (!read.ok) return undefined;
	const { name, url, fields, versions, open, formerly } = read.file;
	if (!fields || (!versions && !open)) return undefined;
	if (fields.page?.startsWith('https://') && bareHost(fields.page) !== bareHost(url)) {
		return undefined;
	}
	const { number, version, id, page } = fields;
	return {
		item,
		name,
		fields: {
			...(number ? { number } : {}),
			...(version ? { version } : {}),
			...(id ? { id } : {}),
			...(page ? { page } : {})
		},
		...(versions ? { versions: true } : {}),
		...(open ? { open } : {}),
		...(formerly ? { formerly } : {})
	};
}

/** `link` on the site's own host when it is on its former one; undefined when it isn't. */
function onHost(link: string, { formerly, fields, open }: OutsideSite): string | undefined {
	const now = fields.page?.startsWith('https://') ? fields.page : open;
	if (!formerly || !now) return undefined;
	const text = link.trim();
	try {
		const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
		return bareHost(url.href) === formerly
			? `https://${new URL(now).hostname}${url.pathname}`
			: undefined;
	} catch {
		return undefined;
	}
}

/**
 * The script a link names on one of these sites, the first that knows it. A site's own address
 * comes before what another says it was formerly.
 */
export function scriptOnSites(
	sites: readonly OutsideSite[],
	link: string
): ({ item: string } & SiteScriptRef) | undefined {
	for (const site of sites) {
		const found = linkedScript(site, link);
		if (found) return { item: site.item, ...found };
	}
	for (const site of sites) {
		const now = onHost(link, site);
		const found = now && linkedScript(site, now);
		if (found) return { item: site.item, ...found };
	}
	return undefined;
}
