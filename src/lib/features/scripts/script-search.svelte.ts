/**
 * A search for scripts (Search's `ScriptPicker.svelte`, the script chooser's `OnlineScripts.svelte`):
 * the Workshop's scripts and those of the Library's connectors, as the one list the table shows.
 * Made while its component starts, so its effects belong to it.
 */
import { untrack } from 'svelte';
import { locale, t } from '#lib/i18n/locale.svelte.ts';
import type { CharacterId, GameData } from '#lib/core/data/index.ts';
import {
	EMPTY_SCRIPT_QUERY,
	normaliseSearch,
	scriptQueryParams,
	type ScriptQuery,
	type ScriptSort
} from '#lib/core/connectors/script-query.ts';
import { linkedScript } from '#lib/core/connectors/connector-open.ts';
import type { ConnectorPage } from '#lib/core/connectors/connector-file.ts';
import { fetchSiteScript, searchConnector } from '#lib/features/workshop/workshop-api.ts';
import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
import { libraryConnectors, type LibraryConnector } from './library-connectors.svelte.ts';
import { recentScripts } from './current-script.svelte.ts';
import { ScriptFetchError } from './script-fetch-error.ts';
import { filterRows, sortRows, type RowSort } from './picker-rows.ts';
import { mergePages, RemoteSearch } from './remote-search.svelte.ts';
import { describeSource } from './saved-scripts.ts';
import {
	connectorSearchProvider,
	localListings,
	SCRIPTS_PAGE_PROVIDERS,
	recentProvider,
	type LocalContext,
	type ScriptListing
} from './script-providers.ts';

/** What the table's headers filter by. */
export type ScriptFilters = Omit<ScriptQuery, 'term' | 'sort'>;

/**
 * Each source turned on: still loading, loaded, or failed. A failed source doesn't hold up the others.
 */
type SourceState = 'loading' | 'done' | 'failed';

const DEBOUNCE_MS = 400;

function noFilters(): ScriptFilters {
	const { type, include, exclude, author, oneDemon, officialOnly } = EMPTY_SCRIPT_QUERY;
	return { type, include: [...include], exclude: [...exclude], author, oneDemon, officialOnly };
}

/** Source names in a sentence: "BotC Scripts and Bloodstar Clocktica". */
const inWords = (names: readonly string[]): string =>
	new Intl.ListFormat(locale.current, { type: 'conjunction' }).format(names);

/**
 * What to search, and the typed words. Getters, each read on its own: typing must not look like a
 * change of connectors, which starts their searches again.
 */
interface SearchInput {
	readonly workshop: boolean;
	readonly connectors: readonly LibraryConnector[];
	readonly term: string;
}

/** A connector that searches its site, with its search. */
interface SearchedConnector {
	connector: LibraryConnector;
	remote: RemoteSearch<ScriptQuery>;
}

/** A connector's own search; one that doesn't search its site has none. */
function connectorSearch(connector: LibraryConnector): SearchedConnector[] {
	const { item, version, file } = connector;
	if (!file.search) return [];
	/** A link is one script on its own site's connector, and nothing on any other. */
	async function byLink(link: string): Promise<ConnectorPage> {
		const found = linkedScript(file, link);
		if (!found) return { scripts: [], count: 0, hasMore: false };
		const { script } = await fetchSiteScript(
			item,
			version,
			'id' in found ? found : { version: 'latest', ...found }
		);
		return { scripts: script ? [script] : [], count: script ? 1 : 0, hasMore: false };
	}
	const provider = connectorSearchProvider({ item, name: file.name }, file.search, (query, page) =>
		(/^https?:\/\//i.test(query.term.trim())
			? byLink(query.term)
			: searchConnector(item, version, query, page)
		).catch((e: unknown) => {
			// The site being down or refusing is expected (`RemoteSearch`).
			throw new ScriptFetchError(e instanceof Error ? e.message : String(e));
		})
	);
	const remote = new RemoteSearch(provider, (q) => String(scriptQueryParams(q)));
	return [{ connector, remote }];
}

export class ScriptSearch {
	readonly #input: SearchInput;

	sort = $state<RowSort | undefined>();
	data = $state.raw<GameData>();
	filters = $state<ScriptFilters>(noFilters());
	/** Rows left after the table's own column filters (Name, Likes, No.). */
	shownCount = $state(0);

	readonly term = $derived.by(() => this.#input.term);
	readonly workshop = $derived.by(() => this.#input.workshop);
	readonly connectors = $derived.by(() => this.#input.connectors);
	readonly #searched = $derived(this.connectors.flatMap(connectorSearch));
	/** The connectors read as one list. */
	readonly #listed = $derived(this.connectors.filter((c) => !c.file.search));
	/** Changes with what is searched. */
	readonly sourcesKey = $derived(
		[this.workshop ? 'workshop' : '', ...this.connectors.map((c) => c.item)].join(',')
	);
	/** Whether a source on shows likes and numbers. */
	readonly voted = $derived(this.#searched.some(({ connector }) => connector.file.fields?.likes));

	constructor(input: SearchInput) {
		this.#input = input;

		let prevSources = untrack(() => this.sourcesKey);
		$effect(() => {
			if (this.sourcesKey === prevSources) return;
			prevSources = this.sourcesKey;
			// Likes and No. come and go with the sites that have them, so the sort starts again.
			untrack(() => (this.sort = undefined));
		});

		// Untracked: a failed load must not re-run this and try again in a loop.
		$effect(() => {
			if (this.workshop) untrack(() => void workshopList.load());
		});

		// Each connector's list is asked for once it is searched.
		$effect(() => {
			const wanted = this.#listed;
			untrack(() => {
				for (const connector of wanted) void libraryConnectors.load(connector);
			});
		});

		// Each connector that searches, on its own, so one's answer never asks another again. A
		// search runs after a pause in typing or a change of filters.
		$effect(() => {
			for (const { remote } of this.#searched) {
				$effect(() => {
					const d = this.data;
					if (!d || this.queryKey === remote.searched) return;
					const q = $state.snapshot(this.query) as ScriptQuery;
					const timer = setTimeout(
						() => void remote.load(q, 1, d),
						remote.searched === undefined ? 0 : DEBOUNCE_MS
					);
					return () => clearTimeout(timer);
				});
				$effect(() => () => remote.abort());
			}
		});
	}

	readonly #localContext = $derived.by((): LocalContext | undefined => {
		const data = this.data;
		return (
			data && {
				data,
				workshop: this.workshop ? workshopList.items : [],
				connectors: this.#listed.map((connector) => {
					const state = libraryConnectors.state(connector);
					return {
						item: connector.item,
						name: connector.file.name,
						scripts: state.status === 'done' ? state.scripts : []
					};
				}),
				recent: recentScripts.list,
				profile: [],
				describe: describeSource
			}
		);
	});
	/**
	 * The rows of the sources held as one list. Each source keeps its own rows: a script two
	 * sources list shows twice, once with each Source.
	 */
	readonly #local = $derived.by(() => {
		const context = this.#localContext;
		return context
			? SCRIPTS_PAGE_PROVIDERS.flatMap((provider) => localListings(context, [provider]))
			: [];
	});
	/** Saved scripts: not listed here (the Library lists them), but the details show the latest. */
	readonly savedListings = $derived(
		this.#localContext ? localListings(this.#localContext, [recentProvider]) : []
	);

	/** Local rows, filtered on the device by the same header filters the sites use. */
	readonly #shownLocal = $derived.by(() => {
		const { type, ...filters } = this.filters;
		const rows = filterRows(
			this.#local.map((l) => l.row),
			{ term: this.term, sources: ['workshop', 'connector'], kind: type, ...filters },
			this.data
		);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read inside one derived
		const keys = new Set(rows.map((r) => r.key));
		return this.#local.filter((l) => keys.has(l.row.key));
	});

	/** A site picks which results come first: most likes, or by upload order for No. */
	readonly siteSort = $derived<ScriptSort>(
		this.sort?.column === 'number' ? (this.sort.descending ? 'newest' : 'oldest') : 'votes'
	);
	/** What the sites searched page by page are asked. */
	readonly query = $derived<ScriptQuery>({
		...this.filters,
		sort: this.siteSort,
		term: normaliseSearch(this.term)
	});
	readonly queryKey = $derived(String(scriptQueryParams(this.query)));

	toggleCharacter(list: 'include' | 'exclude', id: CharacterId) {
		const other = list === 'include' ? 'exclude' : 'include';
		const has = this.filters[list].includes(id);
		this.filters[list] = has
			? this.filters[list].filter((c) => c !== id)
			: [...this.filters[list], id];
		// A character can't be both required and ruled out.
		if (!has) this.filters[other] = this.filters[other].filter((c) => c !== id);
	}

	#connectorState(connector: LibraryConnector): SourceState {
		const remote = this.#searched.find((s) => s.connector === connector)?.remote;
		if (!remote) return libraryConnectors.state(connector).status;
		if (remote.failure) return 'failed';
		return remote.searched === this.queryKey ? 'done' : 'loading';
	}
	readonly #workshopState = $derived<SourceState>(
		workshopList.status === 'ready'
			? 'done'
			: workshopList.status === 'failed'
				? 'failed'
				: 'loading'
	);
	/** The names of the sources in one state. */
	readonly #namesIn = (state: SourceState) => [
		...(this.workshop && this.#workshopState === state ? [t('scripts.sources.workshop')] : []),
		...this.connectors.filter((c) => this.#connectorState(c) === state).map((c) => c.file.name)
	];
	/** The sources still answering. */
	readonly pending = $derived(this.#namesIn('loading'));
	readonly #failed = $derived(this.#namesIn('failed'));
	/** A source couldn't be reached, which `status` says. */
	readonly failing = $derived(this.#failed.length > 0);
	/** Every source has answered, and none has a script to list, whatever is typed or filtered. */
	readonly bare = $derived(
		!!this.data &&
			this.pending.length === 0 &&
			this.#searched.length === 0 &&
			this.#local.length === 0
	);

	/**
	 * Every source's rows in one list, shown only once every source has answered (Trevor,
	 * 2026-10-18), so rows never jump about as each one arrives. The sites searched page by page
	 * come last, so their further pages add to the end.
	 */
	readonly shown = $derived.by<ScriptListing[]>(() => {
		if (!this.data || this.pending.length > 0) return [];
		const all = [...this.#shownLocal, ...mergePages(this.#searched.map((s) => s.remote))];
		if (!this.sort) return all;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read inside one derived
		const byKey = new Map(all.map((l) => [l.row.key, l]));
		return sortRows(
			all.map((l) => l.row),
			this.sort
		).map((row) => byKey.get(row.key)!);
	});

	/** The one site searched, when nothing else is: its own count says more than the rows so far. */
	readonly #siteStatus = $derived.by(() => {
		if (this.workshop || this.connectors.length !== 1 || !this.#searched[0]) return undefined;
		const { remote, connector } = this.#searched[0];
		if (remote.count === undefined) return undefined;
		if (remote.failure) return remote.failure;
		if (remote.loading && remote.listings.length === 0) return t('scripts.site.searching');
		return remote.searched === undefined || !remote.count
			? t('common.none')
			: t('scripts.site.count', {
					count: remote.count,
					name: connector.file.name,
					sort: t(`scripts.site.sort.${this.siteSort}`).toLowerCase()
				});
	});
	readonly #failedNote = $derived(
		this.#failed.length > 0 ? t('scripts.sources.failed', { names: inWords(this.#failed) }) : ''
	);
	/** The line under the table. */
	readonly status = $derived(
		!this.data
			? t('scripts.picker.loading')
			: this.pending.length > 0
				? t('scripts.sources.searching', { names: inWords(this.pending) })
				: (this.#siteStatus ??
					(this.shownCount === 0
						? t('common.none')
						: t('scripts.picker.count', { count: this.shownCount })) + this.#failedNote)
	);

	/** The searches with another page to ask for. */
	readonly #unfinished = $derived(
		this.#searched.map((s) => s.remote).filter((remote) => remote.hasMore)
	);
	/**
	 * More results from the sites searched page by page load by themselves when the list's end
	 * comes near (Trevor, 2026-10-17: no More button). The table keeps the space of the results
	 * still to come, so scrolling never stops at the end of a page, and asks again after each page
	 * arrives.
	 */
	readonly rest = $derived(this.#unfinished.reduce((sum, remote) => sum + remote.rest, 0));
	loadMore() {
		const { data } = this;
		if (!data || this.#unfinished.some((remote) => remote.loading)) return;
		const query = $state.snapshot(this.query) as ScriptQuery;
		for (const remote of this.#unfinished) void remote.load(query, remote.page + 1, data);
	}
}
