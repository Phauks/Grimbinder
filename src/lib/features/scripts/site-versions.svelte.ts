/**
 * Which versions a script's site publishes (Trevor, 2026-10-16/17: see whether a saved version 12
 * has a newer one, and view previous versions while searching, loading or saved): any connector
 * that says where its site keeps them. Asked through our Worker once per page visit per script,
 * when its details are shown. Pasted and file scripts have none.
 *
 * For any screen: `siteScript(source)` says which script on which site a source is, then
 * `siteVersions.load(ref)` and `siteVersions.get(ref)` give the list, and `siteTarget(ref,
 * version)` loads one of them.
 */
import { outside } from '#lib/features/workshop/outside.svelte.ts';
import { fetchSiteScript } from '#lib/features/workshop/workshop-api.ts';
import { libraryConnectors } from './library-connectors.svelte.ts';
import type { ScriptSource } from './saved-scripts.ts';
import type { LinkTarget } from './script-links.ts';

/** One script on a connector's site, whichever version. */
export interface SiteRef {
	item: string;
	number: number;
}

export interface SiteVersions {
	/** Newest first. */
	versions: readonly string[];
	latest?: string;
}

const lists = $state<Record<string, SiteVersions | undefined>>({});
/** Asked for this visit; one that failed (offline, site down) is asked again next time. */
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only guards the fetch, never shown
const asked = new Set<string>();

const keyOf = (ref: SiteRef) => `${ref.item}:${ref.number}`;

/** The script on its site a source is, with the version it is; undefined when none has any. */
export function siteScript(
	source: ScriptSource | undefined
): { ref: SiteRef; version: string } | undefined {
	if (source?.kind !== 'connector' || source.number === undefined) return undefined;
	const { item, number, version } = source;
	// A connector taken out of the Library is asked nothing more, unless it is still in the Workshop.
	const asks = libraryConnectors.get(item)?.file.versions ?? outside.site(item)?.versions;
	return version && asks ? { ref: { item, number }, version } : undefined;
}

/** How one version is loaded. */
export const siteTarget = (
	{ item, number }: SiteRef,
	version: string
): Extract<LinkTarget, { kind: 'connector'; number: number }> => ({
	kind: 'connector',
	item,
	number,
	version
});

async function ask({ item, number }: SiteRef): Promise<SiteVersions> {
	const { versions } = await fetchSiteScript(item, libraryConnectors.get(item)?.version, {
		number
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
			lists[key] = await ask(ref);
		} catch {
			// Offline or the site down: expected, and the versions simply aren't offered.
			asked.delete(key);
		}
	}
};
