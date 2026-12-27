/**
 * Where the script picker finds scripts. Each source is a provider with the same shape, so
 * another site can be added as one more provider (Trevor, 2026-10-16):
 * - a local provider lists scripts already on the device or bundled with the app, and the
 *   picker searches, filters and sorts them itself (`picker-rows.ts`);
 * - a remote provider searches a site page by page, which sorts and filters for us.
 * Every row says how to load it (`LoadTarget`), and carries its characters for the preview.
 * Design: 08-script-loading.md §5.6.
 */
import {
	editionScript,
	loadScript,
	OFFICIAL_EDITIONS,
	scriptToJson,
	type GameData
} from '#lib/core/data/index.ts';
import type { ProfileScriptEntry } from '#lib/features/account/profile-scripts.ts';
import { withSiteDetails } from './site-scripts.ts';
import { isFromLink, type LinkedScript } from './linked-scripts.ts';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import type { SiteScriptRef } from '#lib/core/connectors/connector-open.ts';
import type { ConnectorEntry, ConnectorPage } from '#lib/core/connectors/connector-file.ts';
import { leftToFilter, type ConnectorSearch } from '#lib/core/connectors/connector-search.ts';
import type { ScriptQuery } from '#lib/core/connectors/script-query.ts';
import {
	connectorNamedRow,
	filterRows,
	pickerRow,
	unknownRow,
	workshopRow,
	type PickerRow,
	type PickerSource
} from './picker-rows.ts';
import { sameScript, sourcePage, type SavedScript, type ScriptSource } from './saved-scripts.ts';

/** How a row's script is loaded when the Storyteller taps Load. */
export type LoadTarget =
	| { kind: 'edition'; edition: string }
	| { kind: 'saved'; saved: SavedScript }
	| { kind: 'json'; json: unknown[]; source: ScriptSource }
	/** A script on a connector's site (`site-versions.svelte.ts`); without a version, its latest. */
	| ({ kind: 'connector'; item: string } & SiteScriptRef)
	/** A Workshop script, fetched by its item id (`workshop-api.ts`). */
	| { kind: 'workshop'; id: string }
	/** A script a Workshop collection links to on another site (`linked-scripts.ts`). */
	| { kind: 'linked'; script: LinkedScript };

/** One row of the picker, and how to load it. */
export interface ScriptListing {
	row: PickerRow;
	target: LoadTarget;
	/**
	 * What the script is, to mark the current one; undefined when it can't be known yet. JSON
	 * is as saving writes it (`scriptToJson`), so a saved copy matches the row it came from.
	 */
	identity?: Pick<SavedScript, 'edition' | 'json'>;
	/** Set for Recent rows, which can be removed. */
	saved?: SavedScript;
}

/** A connector as its rows name it: its Workshop item and its name. */
export interface ConnectorSource {
	item: string;
	name: string;
}

/** Everything the local providers read. */
export interface LocalContext {
	data: GameData;
	/** The Workshop's listed items; its scripts are a source. */
	workshop?: readonly WorkshopItem[];
	/** The connectors turned on, each with the scripts its list held (`library-connectors.svelte.ts`). */
	connectors?: readonly (ConnectorSource & { scripts: readonly ConnectorEntry[] })[];
	recent: readonly SavedScript[];
	profile: readonly ProfileScriptEntry[];
	/** Says where a saved script came from. */
	describe: (source: ScriptSource) => string;
}

export interface LocalProvider {
	kind: 'local';
	id: PickerSource;
	listings(context: LocalContext): ScriptListing[];
}

/** One page of a remote search. */
export interface RemotePage {
	page: number;
	/** How many match in all; undefined when the site doesn't say. */
	count: number | undefined;
	hasMore: boolean;
	listings: ScriptListing[];
}

export interface RemoteProvider<Query> {
	kind: 'remote';
	id: Extract<PickerSource, 'connector'>;
	search(query: Query, page: number, data: GameData, signal?: AbortSignal): Promise<RemotePage>;
}

const officialProvider: LocalProvider = {
	kind: 'local',
	id: 'official',
	listings: ({ data }) =>
		OFFICIAL_EDITIONS.flatMap((edition) => {
			const script = editionScript(edition.id, data);
			return script
				? [
						{
							row: pickerRow(script, `official:${edition.id}`, 'official'),
							target: { kind: 'edition', edition: edition.id },
							identity: { edition: edition.id, json: [] }
						}
					]
				: [];
		})
};

/** The Workshop's scripts (Trevor, 2026-12-17: Scripts in Search lists them with the sites'). */
const workshopProvider: LocalProvider = {
	kind: 'local',
	id: 'workshop',
	listings: ({ workshop = [] }) =>
		workshop
			.filter((item) => item.kind === 'script')
			.map((item) => ({ row: workshopRow(item), target: { kind: 'workshop', id: item.id } }))
};

/** A script's row and what it is, whether or not a game on this device has its characters. */
function listedJson(
	json: unknown[],
	data: GameData,
	key: string,
	source: PickerSource,
	note?: string
): Required<Pick<ScriptListing, 'row' | 'identity'>> | undefined {
	const { script, unknown } = loadScript(json, data);
	if (unknown) return { row: unknownRow(json, key, source, note), identity: { json } };
	return (
		script && {
			row: pickerRow(script, key, source, note),
			identity: { json: scriptToJson(script) }
		}
	);
}

/**
 * One script a connector brought back, read by the app's own script checks like any other;
 * undefined when it isn't a script. The name and author the site gives are kept in it.
 */
function connectorListing(
	connector: ConnectorSource,
	entry: ConnectorEntry,
	key: string,
	data: GameData
): ScriptListing | undefined {
	if (!entry.json) {
		const { id, number } = entry;
		const ref = id !== undefined ? { id } : number !== undefined ? { number } : undefined;
		return (
			ref && {
				row: connectorNamedRow(connector, entry, key, data),
				target: { kind: 'connector', item: connector.item, ...ref }
			}
		);
	}
	const json = withSiteDetails({ ...entry, content: entry.json }) as unknown[];
	const listed = listedJson(json, data, `connector:${connector.item}:${key}`, 'connector');
	if (!listed) return undefined;
	const { page, version, likes, number, type } = entry;
	const { row, identity } = listed;
	return {
		row: {
			...row,
			sourceName: connector.name,
			...(type ? { kind: type } : {}),
			...(page ? { page } : {}),
			...(version ? { version } : {}),
			...(likes === undefined ? {} : { likes }),
			...(number === undefined ? {} : { number })
		},
		target: {
			kind: 'json',
			json,
			source: {
				kind: 'connector',
				item: connector.item,
				name: connector.name,
				...(number === undefined ? {} : { number }),
				...(version ? { version } : {}),
				...(page ? { page } : {})
			}
		},
		identity
	};
}

/** Connectors from the Library (Trevor, 2026-12-18) that read one list: each one's scripts. */
const connectorProvider: LocalProvider = {
	kind: 'local',
	id: 'connector',
	listings: ({ data, connectors = [] }) =>
		connectors.flatMap((connector) =>
			connector.scripts.flatMap(
				(entry, at) => connectorListing(connector, entry, String(at), data) ?? []
			)
		)
};

/**
 * A connector that searches its site page by page (Trevor, 2026-12-24). The site narrows what it
 * can be asked for; the rest of the filters are applied here to what it sent.
 */
export function connectorSearchProvider(
	connector: ConnectorSource,
	search: ConnectorSearch,
	searchPage: (query: ScriptQuery, page: number) => Promise<ConnectorPage>
): RemoteProvider<ScriptQuery> {
	return {
		kind: 'remote',
		id: 'connector',
		async search(query, page, data) {
			const found = await searchPage(query, page);
			const listings = found.scripts.flatMap(
				(entry, at) =>
					connectorListing(
						connector,
						entry,
						// A script the site numbers keeps its key, so one two pages both hold shows once.
						entry.number === undefined ? `${page}-${at}` : `no-${entry.number}`,
						data
					) ?? []
			);
			const { type, ...left } = leftToFilter(search, query);
			const kept = new Set(
				filterRows(
					listings.map((l) => l.row),
					{ term: '', sources: ['connector'], kind: type ?? '', ...left },
					data
				)
			);
			return {
				page,
				count: found.count,
				hasMore: found.hasMore,
				listings: listings.filter((l) => kept.has(l.row))
			};
		}
	};
}

export const recentProvider: LocalProvider = {
	kind: 'local',
	id: 'recent',
	listings: ({ data, recent, describe }) =>
		recent.flatMap((saved) => {
			if (saved.edition) return [];
			const note = describe(saved.source);
			const listed = listedJson(saved.json, data, `recent:${saved.scriptId}`, 'recent', note);
			return listed
				? [
						{
							row: {
								...listed.row,
								page: sourcePage(saved.source)
							},
							target: { kind: 'saved', saved },
							identity: saved,
							saved
						}
					]
				: [];
		})
};

export const profileProvider: LocalProvider = {
	kind: 'local',
	id: 'profile',
	listings: ({ data, profile, describe }) =>
		profile.flatMap((entry) => {
			const { json, source } = entry.script;
			const listed = listedJson(json, data, `profile:${entry.id}`, 'profile', describe(source));
			return listed
				? [
						{
							row: {
								...listed.row,
								page: sourcePage(source)
							},
							target: { kind: 'json', json, source },
							identity: listed.identity
						}
					]
				: [];
		})
};

/** Local sources in the order the table lists them. */
const LOCAL_PROVIDERS: readonly LocalProvider[] = [
	officialProvider,
	recentProvider,
	profileProvider
];

/** The Scripts page leaves out the base three: they are always in New game (Trevor, 2026-10-16). */
export const SCRIPTS_PAGE_PROVIDERS: readonly LocalProvider[] = [
	workshopProvider,
	connectorProvider
];

/** Every local row, each script once (the first source to list it wins). */
export function localListings(
	context: LocalContext,
	providers: readonly LocalProvider[] = LOCAL_PROVIDERS
): ScriptListing[] {
	const list: ScriptListing[] = [];
	const seen: Pick<SavedScript, 'edition' | 'json'>[] = [];
	for (const provider of providers) {
		for (const listing of provider.listings(context)) {
			const identity = listing.identity;
			if (identity && seen.some((other) => sameScript(other, identity))) continue;
			if (identity) seen.push(identity);
			list.push(listing);
		}
	}
	return list;
}

/** Whether a row is the script `saved` holds. */
export function matchesSaved(saved: SavedScript, listing: ScriptListing): boolean {
	if (listing.identity) return sameScript(saved, listing.identity);
	if (listing.target.kind === 'workshop') {
		return saved.source.kind === 'workshop' && saved.source.id === listing.target.id;
	}
	if (listing.target.kind === 'linked') {
		return isFromLink(saved.source, listing.target.script.link);
	}
	if (listing.target.kind === 'connector') {
		const { source } = saved;
		const { target } = listing;
		if (source.kind !== 'connector' || source.item !== target.item) return false;
		if ('id' in target) return source.id === target.id;
		// A row that names no version stands for the script, whichever version is saved.
		return (
			source.number === target.number && (!target.version || source.version === target.version)
		);
	}
	return false;
}

/** The saved record for a row, if the row's script is in the user's saved scripts. */
export function findSaved(
	saved: readonly SavedScript[],
	listing: ScriptListing
): SavedScript | undefined {
	const own = listing.saved;
	if (own && saved.some((s) => s.scriptId === own.scriptId)) return own;
	return saved.find((s) => matchesSaved(s, listing));
}
