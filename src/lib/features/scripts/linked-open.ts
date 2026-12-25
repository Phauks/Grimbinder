/**
 * Opening a script a Workshop collection links to (`linked-scripts.ts`): fetching it from its site,
 * and its row in the script's details. Apart from the list, so New game only loads it when needed.
 */
import { driveFileId } from '#lib/core/data/drive-file.ts';
import { foldForSearch } from '#lib/core/text/fold.ts';
import type { BundleScript } from '#lib/core/workshop/bundle-file.ts';
import { fetchDriveScript } from '#lib/features/workshop/workshop-api.ts';
import { fetchLinkTarget, type FetchedScript } from './fetch-script.ts';
import { linkedSite, type LinkedScript } from './linked-scripts.ts';
import { ScriptFetchError } from './script-fetch-error.ts';
import { resolveLink } from './script-links.ts';
import { nameFromListing } from './script-names.ts';
import type { ScriptListing } from './script-providers.ts';

/** The script from its site; one that names itself nothing takes the collection's name for it. */
export async function fetchLinked({ name, link, from }: LinkedScript): Promise<FetchedScript> {
	if (from && driveFileId(link)) {
		const json = await fetchDriveScript(from.item, from.version, from.place).catch((e: unknown) => {
			throw new ScriptFetchError(e instanceof Error ? e.message : String(e), link);
		});
		return {
			text: JSON.stringify(nameFromListing(json, name)),
			source: { kind: 'link', url: link }
		};
	}
	return fetchLinkTarget(resolveLink(link), link);
}

/** It as a row the script's details show, before it has loaded. */
export function linkedListing(script: BundleScript & LinkedScript): ScriptListing {
	const { name, link, author = '', from } = script;
	return {
		row: {
			key: `linked:${link}`,
			name,
			author,
			source: 'connector',
			sourceName: linkedSite(link),
			note: '',
			kind: 'Full',
			characters: 0,
			unsized: true,
			entries: [],
			page: link,
			haystack: foldForSearch(`${name}\n${author}`)
		},
		target: { kind: 'linked', script: { name, link, ...(from ? { from } : {}) } }
	};
}
