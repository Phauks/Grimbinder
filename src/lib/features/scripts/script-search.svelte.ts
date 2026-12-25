/**
 * The Scripts page's search (`ScriptPicker.svelte`): the sources turned on, each source's rows,
 * the BotC Scripts query and its pages, and the one list the table shows. Made while the picker
 * starts, so its effects belong to the picker.
 */
import { untrack } from 'svelte';
import { locale, t } from '#lib/i18n/locale.svelte.ts';
import { loadScriptText, type CharacterId, type GameData } from '#lib/core/data/index.ts';
import {
	normaliseSearch,
	scriptQueryParams,
	type ScriptQuery
} from '#lib/core/connectors/script-query.ts';
import { linkedScript } from '#lib/core/connectors/connector-open.ts';
import type { ConnectorPage } from '#lib/core/connectors/connector-file.ts';
import { fetchSiteScript, searchConnector } from '#lib/features/workshop/workshop-api.ts';
import { parseBotcScriptsRef, scriptPageUrl } from './botcscripts-address.ts';
import {
	EMPTY_QUERY,
	searchPath,
	type BotcScriptsQuery,
	type BotcScriptsSort
} from './botcscripts-api.ts';
import { collectionScripts } from './collection.svelte.ts';
import { bloodstarScripts } from './bloodstar.svelte.ts';
import { homebrewScripts } from './homebrew-scripts.svelte.ts';
import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
import { libraryConnectors, type LibraryConnector } from './library-connectors.svelte.ts';
import { fetchRemote, remotePreviews } from './remote-previews.svelte.ts';
import { worldCupScripts } from './world-cup.svelte.ts';
import { recentScripts } from './current-script.svelte.ts';
import { searchBotcScripts } from './fetch-script.ts';
import { ScriptFetchError } from './script-fetch-error.ts';
import { filterRows, pickerRow, sortRows, type RowSort } from './picker-rows.ts';
import { mergePages, RemoteSearch } from './remote-search.svelte.ts';
import { describeSource } from './saved-scripts.ts';
import type { PageSource } from './search-sources.ts';
import {
	botcProvider,
	connectorSearchProvider,
	localListings,
	SCRIPTS_PAGE_PROVIDERS,
	recentProvider,
	type LocalContext,
	type ScriptListing
} from './script-providers.ts';

export type BotcFilters = Omit<BotcScriptsQuery, 'term'>;

/**
 * Each source turned on: still loading, loaded, or failed (with nothing kept from last
 * time). A failed source doesn't hold up the others.
 */
type SourceState = 'loading' | 'done' | 'failed';

const DEBOUNCE_MS = 400;

function noFilters(): BotcFilters {
	const blank: Partial<BotcScriptsQuery> = { ...EMPTY_QUERY };
	delete blank.term;
	return blank as BotcFilters;
}

function listState(status: string, kept: number): SourceState {
	if (status === 'ready') return 'done';
	if (status === 'error') return kept > 0 ? 'done' : 'failed';
	return 'loading';
}

/** Source names in a sentence: "BotC Scripts and Bloodstar Clocktica", connectors' last. */
function sourceNames(list: readonly PageSource[], connectors: readonly string[] = []): string {
	const names = [...list.map((s) => t(`scripts.picker.source.${s}`)), ...connectors];
	return new Intl.ListFormat(locale.current, { type: 'conjunction' }).format(names);
}

/**
 * What the page asks for: the sources turned on and the typed words. `connectors`: the
 * Library's connectors turned on are searched too (Search; the script sheet asks one source).
 */
interface SearchInput {
	sources: PageSource[];
	term: string;
	connectors?: boolean;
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
	readonly #input: () => SearchInput;

	sort = $state<RowSort | undefined>();
	data = $state.raw<GameData>();
	botcFilters = $state<BotcFilters>(noFilters());
	/** Rows left after the table's own column filters (Name, Likes, No.). */
	shownCount = $state(0);
	readonly botc = new RemoteSearch(botcProvider(searchBotcScripts), (q) => searchPath(q));

	readonly sources = $derived.by(() => this.#input().sources);
	readonly term = $derived.by(() => this.#input().term);
	readonly sourcesKey = $derived(this.sources.join(','));
	readonly searchingBotc = $derived(this.sources.includes('botc'));

	/** The Library's connectors searched, when the page asks for them. */
	readonly connectors = $derived.by(() => (this.#input().connectors ? libraryConnectors.on : []));
	readonly #searched = $derived(this.connectors.flatMap(connectorSearch));
	/** The connectors read as one list. */
	readonly #listed = $derived(this.connectors.filter((c) => !c.file.search));
	/** Whether a source on shows likes and numbers, as BotC Scripts does. */
	readonly voted = $derived(
		this.searchingBotc || this.#searched.some(({ connector }) => connector.file.fields?.likes)
	);

	constructor(input: () => SearchInput) {
		this.#input = input;

		let prevSources = untrack(() => this.sourcesKey);
		$effect(() => {
			if (this.sourcesKey === prevSources) return;
			prevSources = this.sourcesKey;
			// Likes and No. come and go with BotC Scripts, so the sort starts again.
			untrack(() => (this.sort = undefined));
		});

		// A list is only fetched once its source is turned on.
		$effect(() => {
			const wanted = this.sources;
			// Untracked: a failed load must not re-run this and try again in a loop.
			untrack(() => {
				if (wanted.includes('collection')) void collectionScripts.load();
				if (wanted.includes('homebrew')) void homebrewScripts.load();
				if (wanted.includes('workshop')) void workshopList.load();
				if (wanted.includes('bloodstar')) void bloodstarScripts.load();
				if (wanted.includes('worldcup2023')) void worldCupScripts.load('2023');
				if (wanted.includes('worldcup2025')) void worldCupScripts.load('2025');
			});
		});

		// Each connector's list is asked for once it is searched.
		$effect(() => {
			const wanted = this.#listed;
			untrack(() => {
				for (const connector of wanted) void libraryConnectors.load(connector);
			});
		});

		// A search runs after a pause in typing or a change of filters; links and numbers don't search.
		$effect(() => {
			if (!this.searchingBotc || !this.data || this.botcRef || this.botcKey === this.botc.searched)
				return;
			const q = $state.snapshot(this.botcQuery) as BotcScriptsQuery;
			const d = this.data;
			const timer = setTimeout(
				() => void this.botc.load(q, 1, d),
				this.botc.searched === undefined ? 0 : DEBOUNCE_MS
			);
			return () => clearTimeout(timer);
		});
		$effect(() => () => this.botc.abort());

		// Each connector that searches, on its own, so one's answer never asks another again.
		$effect(() => {
			for (const { remote } of this.#searched) {
				$effect(() => {
					const d = this.data;
					if (!d || this.connectorKey === remote.searched) return;
					const q = $state.snapshot(this.connectorQuery) as ScriptQuery;
					const timer = setTimeout(
						() => void remote.load(q, 1, d),
						remote.searched === undefined ? 0 : DEBOUNCE_MS
					);
					return () => clearTimeout(timer);
				});
				$effect(() => () => remote.abort());
			}
		});

		$effect(() => {
			const target = this.refTarget;
			if (target) untrack(() => void fetchRemote(target).catch(() => {}));
		});
	}

	readonly #localContext = $derived.by((): LocalContext | undefined => {
		const data = this.data;
		return (
			data && {
				data,
				collection: collectionScripts.list,
				homebrew: homebrewScripts.list,
				bloodstar: bloodstarScripts.list,
				workshop: workshopList.items,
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
				describe: describeSource,
				worldCups: { '2023': worldCupScripts.list('2023'), '2025': worldCupScripts.list('2025') },
				worldCupLabel: (year, stage) =>
					`${t(`scripts.picker.source.worldcup${year}`)} · ${t(`scripts.worldCup.${stage}`)}`
			}
		);
	});
	/**
	 * The rows of the sources listed on the device (all but BotC Scripts). Each source keeps its
	 * own rows: a script two sources list shows twice, once with each Source.
	 */
	readonly #local = $derived.by(() => {
		const context = this.#localContext;
		if (!context) return [];
		return SCRIPTS_PAGE_PROVIDERS.filter((p) =>
			p.id === 'connector'
				? this.#listed.length > 0
				: (this.sources as readonly string[]).includes(p.id)
		).flatMap((provider) => localListings(context, [provider]));
	});
	/** Saved scripts: not listed here (the Library lists them), but the details show the latest. */
	readonly savedListings = $derived(
		this.#localContext ? localListings(this.#localContext, [recentProvider]) : []
	);

	/** Local rows, filtered on the device by the same header filters the site uses. */
	readonly #shownLocal = $derived.by(() => {
		const f = this.botcFilters;
		const rows = filterRows(
			this.#local.map((l) => l.row),
			{
				term: this.term,
				sources: [...this.sources, 'connector'],
				kind: f.type,
				author: f.author,
				include: f.include,
				exclude: f.exclude,
				oneDemon: f.oneDemon,
				officialOnly: f.officialOnly
			},
			this.data
		);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read inside one derived
		const keys = new Set(rows.map((r) => r.key));
		return this.#local.filter((l) => keys.has(l.row.key));
	});

	// ---- BotC Scripts: searched on the site, page by page ----

	readonly botcRef = $derived(this.searchingBotc ? parseBotcScriptsRef(this.term) : undefined);
	/** The site picks which results come first: most likes, or by upload order for No. */
	readonly siteSort = $derived<BotcScriptsSort>(
		this.sort?.column === 'number' ? (this.sort.descending ? 'newest' : 'oldest') : 'votes'
	);
	readonly botcQuery = $derived<BotcScriptsQuery>({
		...this.botcFilters,
		sort: this.siteSort,
		term: normaliseSearch(this.term)
	});
	readonly botcKey = $derived(searchPath(this.botcQuery));
	/** The same question for the connectors; Characters from is BotC Scripts' own. */
	readonly connectorQuery = $derived.by((): ScriptQuery => {
		const { type, include, exclude, author, oneDemon, officialOnly, term } = this.botcQuery;
		const sort = this.siteSort === 'match' ? 'votes' : this.siteSort;
		return { term, sort, type, include, exclude, author, oneDemon, officialOnly };
	});
	readonly connectorKey = $derived(String(scriptQueryParams(this.connectorQuery)));

	toggleCharacter(list: 'include' | 'exclude', id: CharacterId) {
		const other = list === 'include' ? 'exclude' : 'include';
		const has = this.botcFilters[list].includes(id);
		this.botcFilters[list] = has
			? this.botcFilters[list].filter((c) => c !== id)
			: [...this.botcFilters[list], id];
		// A character can't be both required and ruled out.
		if (!has) this.botcFilters[other] = this.botcFilters[other].filter((c) => c !== id);
	}

	/**
	 * A typed BotC Scripts link or number is fetched and listed as its own row, so it opens
	 * and saves like any other (Save lives in the details' header, Trevor 2026-10-18).
	 */
	readonly refTarget = $derived(
		this.botcRef ? ({ kind: 'botcscripts', ref: this.botcRef } as const) : undefined
	);
	readonly #refListing = $derived.by((): ScriptListing | undefined => {
		const target = this.refTarget;
		const fetched = target && remotePreviews.get(target);
		if (!target || !fetched || !this.data) return undefined;
		const script = loadScriptText(fetched.text, this.data).script;
		if (!script) return undefined;
		const source = fetched.source;
		const botcSource = source.kind === 'botcscripts' ? source : undefined;
		return {
			row: {
				...pickerRow(script, `botc-ref:${JSON.stringify(target.ref)}`, 'botc'),
				...(botcSource
					? {
							number: botcSource.scriptId,
							version: botcSource.version,
							page: scriptPageUrl(botcSource.scriptId, botcSource.version)
						}
					: {})
			},
			target
		};
	});
	readonly #refFailed = $derived(!!this.refTarget && remotePreviews.failed(this.refTarget));

	readonly #botcState = $derived<SourceState>(
		this.botcRef
			? this.#refFailed
				? 'failed'
				: this.#refListing
					? 'done'
					: 'loading'
			: this.botc.failure
				? 'failed'
				: this.botc.searched === this.botcKey
					? 'done'
					: 'loading'
	);
	stateOf(source: PageSource): SourceState {
		switch (source) {
			case 'botc':
				return this.#botcState;
			case 'collection':
				return listState(collectionScripts.status, collectionScripts.list.length);
			case 'homebrew':
				return listState(homebrewScripts.status, homebrewScripts.list.length);
			case 'bloodstar':
				return listState(bloodstarScripts.status, bloodstarScripts.list.length);
			case 'workshop':
				return workshopList.status === 'ready'
					? 'done'
					: workshopList.status === 'failed'
						? 'failed'
						: 'loading';
			case 'worldcup2023':
				return listState(worldCupScripts.status('2023'), worldCupScripts.list('2023').length);
			case 'worldcup2025':
				return listState(worldCupScripts.status('2025'), worldCupScripts.list('2025').length);
		}
	}
	readonly pendingSources = $derived(this.sources.filter((s) => this.stateOf(s) === 'loading'));
	readonly #failedSources = $derived(this.sources.filter((s) => this.stateOf(s) === 'failed'));
	/** The names of the connectors still loading, and of those that failed. */
	#connectorState(connector: LibraryConnector): SourceState {
		const remote = this.#searched.find((s) => s.connector === connector)?.remote;
		if (!remote) return libraryConnectors.state(connector).status;
		if (remote.failure) return 'failed';
		return remote.searched === this.connectorKey ? 'done' : 'loading';
	}
	readonly #connectorsIn = (state: SourceState) =>
		this.connectors.filter((c) => this.#connectorState(c) === state).map((c) => c.file.name);
	readonly pendingConnectors = $derived(this.#connectorsIn('loading'));
	readonly #failedConnectors = $derived(this.#connectorsIn('failed'));

	/**
	 * Every source's rows in one list, shown only once every source has answered (Trevor,
	 * 2026-10-18), so rows never jump about as each one arrives. The sites searched page by page
	 * come last, so their further pages add to the end.
	 */
	readonly shown = $derived.by<ScriptListing[]>(() => {
		if (!this.data || this.pendingSources.length > 0 || this.pendingConnectors.length > 0) {
			return [];
		}
		const botcRows = !this.searchingBotc
			? []
			: this.botcRef
				? this.#refListing
					? [{ batches: [{ at: 0, listings: [this.#refListing] }] }]
					: []
				: [this.botc];
		const all = [
			...this.#shownLocal,
			...mergePages([...botcRows, ...this.#searched.map((s) => s.remote)])
		];
		if (!this.sort) return all;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read inside one derived
		const byKey = new Map(all.map((l) => [l.row.key, l]));
		return sortRows(
			all.map((l) => l.row),
			this.sort
		).map((row) => byKey.get(row.key)!);
	});

	/** The one site searched, when nothing else is: its own count says more than the rows so far. */
	readonly #onlySite = $derived.by(() => {
		const connectors = this.connectors.length;
		if (this.sources.length === 1 && connectors === 0 && this.searchingBotc && !this.botcRef) {
			return { search: this.botc, name: t('scripts.picker.source.botc') };
		}
		if (this.sources.length > 0 || connectors !== 1 || !this.#searched[0]) return undefined;
		const { remote, connector } = this.#searched[0];
		return remote.count === undefined ? undefined : { search: remote, name: connector.file.name };
	});
	readonly #siteStatus = $derived.by(() => {
		if (!this.#onlySite) return undefined;
		const { search, name } = this.#onlySite;
		if (search.failure) return search.failure;
		if (search.loading && search.listings.length === 0) return t('scripts.botc.searching');
		return search.searched === undefined || !search.count
			? t('common.none')
			: t('scripts.botc.count', {
					count: search.count,
					name,
					sort: t(`scripts.botc.sort.${this.siteSort}`).toLowerCase()
				});
	});
	readonly #failedNote = $derived(
		this.#failedSources.length + this.#failedConnectors.length > 0
			? t('scripts.sources.failed', {
					names: sourceNames(this.#failedSources, this.#failedConnectors)
				})
			: ''
	);
	/** The line under the table. */
	readonly status = $derived(
		!this.data
			? t('scripts.picker.loading')
			: this.pendingSources.length + this.pendingConnectors.length > 0
				? t('scripts.sources.searching', {
						names: sourceNames(this.pendingSources, this.pendingConnectors)
					})
				: (this.#siteStatus ??
					(this.shownCount === 0
						? t('common.none')
						: t('scripts.picker.count', { count: this.shownCount })) + this.#failedNote)
	);

	/** The searches with another page to ask for, and how to ask for it. */
	readonly #unfinished = $derived.by(() => {
		const { botc } = this;
		const more: { search: RemoteSearch<never>; next: (data: GameData) => void }[] = [];
		if (this.searchingBotc && !this.botcRef && botc.hasMore) {
			more.push({
				search: botc,
				next: (data) =>
					void botc.load($state.snapshot(this.botcQuery) as BotcScriptsQuery, botc.page + 1, data)
			});
		}
		for (const { remote } of this.#searched) {
			if (!remote.hasMore) continue;
			more.push({
				search: remote,
				next: (data) =>
					void remote.load(
						$state.snapshot(this.connectorQuery) as ScriptQuery,
						remote.page + 1,
						data
					)
			});
		}
		return more;
	});
	/**
	 * More results from the sites searched page by page load by themselves when the list's end
	 * comes near (Trevor, 2026-10-17: no More button). The table keeps the space of the results
	 * still to come, so scrolling never stops at the end of a page, and asks again after each page
	 * arrives.
	 */
	readonly rest = $derived(this.#unfinished.reduce((sum, { search }) => sum + search.rest, 0));
	loadMore() {
		const { data } = this;
		if (!data || this.#unfinished.some(({ search }) => search.loading)) return;
		for (const { next } of this.#unfinished) next(data);
	}
}
