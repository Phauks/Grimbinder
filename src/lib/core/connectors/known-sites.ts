/**
 * Script sites whose links the app opens before their connector is in the Library: share links and
 * printed QR codes name BotC Scripts' scripts by number (`share.ts`), and people paste links to all
 * three. Each is a public Workshop connector (Trevor, 2026-12-24), so its script is asked for
 * through that item, whichever version is newest. Only how to read a link is here; the sites'
 * addresses stay in the connectors.
 */
import type { ConnectorFields } from './connector-search.ts';
import { linkedScript, type SiteScriptRef } from './connector-open.ts';

export interface KnownSite {
	/** Its Workshop item. */
	item: string;
	name: string;
	/** What its connector's own file says about a script's page and address. */
	fields: ConnectorFields;
	versions?: true;
	open?: string;
	/** A former host, whose links still go around. */
	formerly?: string;
}

/** Share links name this one's scripts by number alone. */
export const BOTC_SCRIPTS: KnownSite = {
	item: 'gw8w3q5n24',
	name: 'BotC Scripts',
	fields: {
		number: 'script_id',
		version: 'version',
		page: 'https://www.botcscripts.com/script/{script_id}/{version}'
	},
	versions: true
};

const HOMEBREW_WIKI: KnownSite = {
	item: 'pe4q4jzg89',
	name: 'BOTC HomeBrew Wiki',
	fields: { id: 'slug', page: 'https://botchomebrew.wiki/s/{slug}' },
	open: 'https://botchomebrew.wiki/api/page-json?type=script&slug={id}'
};

const BLOODSTAR: KnownSite = {
	item: '2dmkqttemi',
	name: 'Bloodstar Clocktica',
	fields: { id: '0', page: 'https://bloodstar.clocktica.com/p/{0}/almanac.html' },
	open: 'https://bloodstar.clocktica.com/p/{id}/script.json',
	formerly: 'bloodstar.xyz'
};

const KNOWN_SITES: readonly KnownSite[] = [BOTC_SCRIPTS, HOMEBREW_WIKI, BLOODSTAR];

export const knownSite = (item: string): KnownSite | undefined =>
	KNOWN_SITES.find((site) => site.item === item);

/** `link` on `host` when it is on a site's former one. */
function onHost(link: string, formerly: string, host: string): string {
	const text = link.trim();
	try {
		const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
		return url.hostname.replace(/^www\./, '') === formerly
			? `https://${host}${url.pathname}`
			: link;
	} catch {
		return link;
	}
}

/** The script a pasted link names on a known site. */
export function knownSiteScript(link: string): ({ item: string } & SiteScriptRef) | undefined {
	for (const { item, formerly, ...file } of KNOWN_SITES) {
		const host = new URL(file.fields.page ?? file.open ?? '').hostname;
		const now = formerly ? onHost(link, formerly, host) : link;
		const found = linkedScript(file, now);
		if (found) return { item, ...found };
	}
	return undefined;
}

/** A script's page on a known site that numbers them. */
export const numberedPage = ({ fields }: KnownSite, number: number, version?: string): string =>
	(fields.page ?? '')
		.replace(`{${fields.number}}`, String(number))
		.replace(`/{${fields.version}}`, version ? `/${encodeURIComponent(version)}` : '');
