/**
 * One remote provider's search results, page by page (`script-providers.ts`). A new search
 * cancels the one before it, so a slow answer never replaces a newer one.
 */
import type { GameData } from '#lib/core/data/index.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { ScriptFetchError } from './script-fetch-error.ts';
import type { RemotePage, RemoteProvider, ScriptListing } from './script-providers.ts';

/** One page's rows, and when it came among every search's later pages; 0 for a first page. */
interface Batch {
	at: number;
	listings: readonly ScriptListing[];
}

let arrived = 0;

/** How many pages in a row may hold nothing to list before a search counts as over. */
const MAX_EMPTY_PAGES = 5;

/**
 * The rows of several searches in one list: each one's first page in the order given, then the
 * later pages as they came, so a page that arrives only ever adds to the end.
 */
export function mergePages(searches: readonly { batches: readonly Batch[] }[]): ScriptListing[] {
	return searches
		.flatMap((search) => search.batches)
		.sort((a, b) => a.at - b.at)
		.flatMap((batch) => batch.listings);
}

export class RemoteSearch<Query> {
	batches = $state.raw<readonly Batch[]>([]);
	readonly listings = $derived(this.batches.flatMap((batch) => batch.listings));
	/** How many match in all; undefined when the site doesn't say. */
	count = $state<number | undefined>(0);
	page = $state(0);
	hasMore = $state(false);
	loading = $state(false);
	failure = $state('');
	/** The key of the search the listings answer; undefined before the first one. */
	searched = $state<string | undefined>(undefined);
	#controller: AbortController | undefined;

	constructor(
		readonly provider: RemoteProvider<Query>,
		readonly keyOf: (query: Query) => string
	) {}

	async load(query: Query, page: number, data: GameData): Promise<void> {
		this.#controller?.abort();
		const mine = new AbortController();
		this.#controller = mine;
		this.loading = true;
		this.failure = '';
		try {
			// Results shift between pages as likes change, so a later page can repeat a row.
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only within this search
			const have = new Set(page === 1 ? [] : this.listings.map((l) => l.row.key));
			let found: RemotePage;
			let fresh: ScriptListing[];
			// The table asks for more only as its rows grow, so a page the filters emptied is passed.
			let empty = 0;
			do {
				found = await this.provider.search(query, page + empty, data, mine.signal);
				if (this.#controller !== mine) return;
				fresh = found.listings.filter((l) => !have.has(l.row.key) && have.add(l.row.key));
			} while (fresh.length === 0 && found.hasMore && ++empty < MAX_EMPTY_PAGES);
			this.batches =
				page === 1
					? [{ at: 0, listings: fresh }]
					: [...this.batches, { at: ++arrived, listings: fresh }];
			this.count = found.count;
			this.page = found.page;
			this.hasMore = found.hasMore && fresh.length > 0;
			this.searched = this.keyOf(query);
		} catch (e) {
			if (e instanceof DOMException && e.name === 'AbortError') return;
			// The site being down or refusing is expected; anything else is a bug worth logging.
			if (!(e instanceof ScriptFetchError)) reportError(e, { area: 'scripts', notify: false });
			this.failure = errorMessage(e);
			if (page === 1) this.batches = [];
		} finally {
			if (this.#controller === mine) this.loading = false;
		}
	}

	/** Rows still to come, for the space the table keeps below; at least one while there are more. */
	get rest(): number {
		if (!this.hasMore) return 0;
		return Math.max(1, (this.count ?? 0) - this.listings.length);
	}

	abort(): void {
		this.#controller?.abort();
	}
}
