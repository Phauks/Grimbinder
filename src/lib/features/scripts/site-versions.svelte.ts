/**
 * Which versions a script's site publishes (Trevor, 2026-10-16/17: see whether a saved version 12
 * has a newer one, and view previous versions while searching, loading or saved): BotC Scripts,
 * and any connector in the Library that says where its site keeps them. Asked through our Worker
 * once per page visit per script, when its details are shown.
 *
 * The official custom scripts page and the Carousel collection's Drive files have no version
 * history we can read; pasted and file scripts have none.
 *
 * For any screen: `siteScript(source)` says which script on which site a source is, then
 * `siteVersions.load(ref)` and `siteVersions.get(ref)` give the list, and `siteTarget(ref,
 * version)` loads one of them.
 */
import { fetchJson } from '#lib/ui/fetch.ts';
import { fetchSiteScript } from '#lib/features/workshop/workshop-api.ts';
import { libraryConnectors } from './library-connectors.svelte.ts';
import type { ScriptSource } from './saved-scripts.ts';
import type { LinkTarget } from './script-links.ts';

/** One script on its site, whichever version. */
export type SiteRef =
	{ site: 'botc'; number: number } | { site: 'connector'; item: string; number: number };

export interface SiteVersions {
	/** Newest first. */
	versions: readonly string[];
	latest?: string;
}

const lists = $state<Record<string, SiteVersions | undefined>>({});
/** Asked for this visit; one that failed (offline, site down) is asked again next time. */
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only guards the fetch, never shown
const asked = new Set<string>();

const keyOf = (ref: SiteRef) =>
	ref.site === 'botc' ? `botc:${ref.number}` : `${ref.item}:${ref.number}`;

/** The script on its site a source is, with the version it is; undefined when none has any. */
export function siteScript(
	source: ScriptSource | undefined
): { ref: SiteRef; version: string } | undefined {
	if (source?.kind === 'botcscripts') {
		return { ref: { site: 'botc', number: source.scriptId }, version: source.version };
	}
	if (source?.kind !== 'connector' || source.number === undefined) return undefined;
	const { item, number, version } = source;
	// A connector taken out of the Library is asked nothing more.
	if (!version || !libraryConnectors.get(item)?.file.versions) return undefined;
	return { ref: { site: 'connector', item, number }, version };
}

/** How one version is loaded. */
export function siteTarget(
	ref: SiteRef,
	version: string
): Extract<LinkTarget, { kind: 'botcscripts' | 'connector' }> {
	return ref.site === 'botc'
		? { kind: 'botcscripts', ref: { kind: 'script', scriptId: ref.number, version } }
		: { kind: 'connector', item: ref.item, number: ref.number, version };
}

async function ask(ref: SiteRef): Promise<SiteVersions | undefined> {
	if (ref.site === 'botc') {
		const { readProxiedVersionList, versionsPath } = await import('./botcscripts-api.ts');
		const { response, body } = await fetchJson(versionsPath(ref.number));
		return response.ok ? readProxiedVersionList(body) : undefined;
	}
	const connector = libraryConnectors.get(ref.item);
	if (!connector) return undefined;
	const { versions } = await fetchSiteScript(ref.item, connector.version, {
		number: ref.number
	});
	return { versions, latest: versions[0] };
}

export const siteVersions = {
	get(ref: SiteRef): SiteVersions | undefined {
		return lists[keyOf(ref)];
	},
	async load(ref: SiteRef): Promise<void> {
		const key = keyOf(ref);
		if (asked.has(key)) return;
		asked.add(key);
		try {
			const list = await ask(ref);
			if (!list) throw new Error('no version list');
			lists[key] = list;
		} catch {
			// Offline or the site down: expected, and the versions simply aren't offered.
			asked.delete(key);
		}
	}
};
