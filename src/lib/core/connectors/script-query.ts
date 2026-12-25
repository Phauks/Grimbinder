/**
 * What Search can ask a site that is searched page by page: BotC Scripts
 * (`features/scripts/botcscripts-api.ts`) or a connector that searches (`connector-search.ts`).
 * Search filters are public, so between the app and our server they travel in the query string
 * (nothing private does, CLAUDE.md).
 */

const SCRIPT_SORTS = ['votes', 'newest', 'oldest'] as const;
export type ScriptSort = (typeof SCRIPT_SORTS)[number];

export interface ScriptQuery {
	term: string;
	sort: ScriptSort;
	/** "Full" or "Teensyville"; '' for both. */
	type: '' | 'Full' | 'Teensyville';
	/** Character ids every result must have / must not have. */
	include: string[];
	exclude: string[];
	author: string;
	/** Exactly one Demon. */
	oneDemon: boolean;
	/** No homebrew or hybrid scripts. */
	officialOnly: boolean;
}

export const EMPTY_SCRIPT_QUERY: ScriptQuery = {
	term: '',
	sort: 'votes',
	type: '',
	include: [],
	exclude: [],
	author: '',
	oneDemon: false,
	officialOnly: false
};

/** Sites' own limits on search terms are generous; Pocket Grimoire sent at most 100. */
const MAX_SEARCH_LENGTH = 100;
const MAX_PAGE = 100;
/** Characters per include or exclude list. */
export const MAX_FILTER_CHARACTERS = 10;
const CHARACTER_ID = /^[a-z0-9_-]{1,40}$/;

/** Trims, collapses spaces and caps a search term. */
export function normaliseSearch(term: string): string {
	return term.trim().replace(/\s+/g, ' ').slice(0, MAX_SEARCH_LENGTH);
}

function characterList(ids: readonly string[]): string[] {
	return [...new Set(ids.map((id) => id.toLowerCase()).filter((id) => CHARACTER_ID.test(id)))]
		.sort()
		.slice(0, MAX_FILTER_CHARACTERS);
}

/** Same query in one canonical form, so equal searches share one cache entry. */
export function normaliseScriptQuery(
	query: Omit<ScriptQuery, 'sort'> & { sort: string }
): ScriptQuery {
	return {
		term: normaliseSearch(query.term),
		sort: SCRIPT_SORTS.find((s) => s === query.sort) ?? 'votes',
		type: query.type === 'Full' || query.type === 'Teensyville' ? query.type : '',
		include: characterList(query.include),
		exclude: characterList(query.exclude),
		author: normaliseSearch(query.author),
		oneDemon: query.oneDemon === true,
		officialOnly: query.officialOnly === true
	};
}

/** A page of a query as our server's query string holds it. */
export function scriptQueryParams(query: ScriptQuery, page = 1): URLSearchParams {
	const q = normaliseScriptQuery(query);
	const params = new URLSearchParams({ page: String(page) });
	if (q.term) params.set('q', q.term);
	if (q.sort !== 'votes') params.set('sort', q.sort);
	if (q.type) params.set('type', q.type);
	if (q.include.length) params.set('include', q.include.join(','));
	if (q.exclude.length) params.set('exclude', q.exclude.join(','));
	if (q.author) params.set('author', q.author);
	if (q.oneDemon) params.set('oneDemon', '1');
	if (q.officialOnly) params.set('official', '1');
	return params;
}

/** The reverse of `scriptQueryParams`, for the Worker. Undefined for a page there can't be. */
export function readScriptQuery(
	params: URLSearchParams
): { query: ScriptQuery; page: number } | undefined {
	const page = Number(params.get('page') ?? '1');
	if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return undefined;
	const list = (name: string) => (params.get(name) ?? '').split(',').filter(Boolean);
	return {
		page,
		query: normaliseScriptQuery({
			term: params.get('q') ?? '',
			sort: params.get('sort') ?? 'votes',
			type: (params.get('type') ?? '') as ScriptQuery['type'],
			include: list('include'),
			exclude: list('exclude'),
			author: params.get('author') ?? '',
			oneDemon: params.get('oneDemon') === '1',
			officialOnly: params.get('official') === '1'
		})
	};
}
