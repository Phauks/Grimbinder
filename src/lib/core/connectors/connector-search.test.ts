import { describe, expect, it } from 'vitest';
import {
	connectorSearchUrl,
	entryPage,
	leftToFilter,
	readConnectorFields,
	readConnectorSearch,
	type ConnectorSearch
} from './connector-search.ts';
import {
	EMPTY_SCRIPT_QUERY,
	readScriptQuery,
	scriptQueryParams,
	type ScriptQuery
} from './script-query.ts';

/** BotC Scripts' own search, as its connector says it (`botcscripts-api.ts` has the same). */
const search: ConnectorSearch = {
	page: 'page',
	words: 'search',
	author: 'author',
	include: 'include',
	exclude: 'exclude',
	choices: {
		full: { script_type: 'Full' },
		teensyville: { script_type: 'Teensyville' },
		oneDemon: { mono_demon: 'true' },
		officialOnly: { include_homebrew: 'false', include_hybrid: 'false' },
		votes: { ordering: '-score' },
		newest: { ordering: '-pk' },
		oldest: { ordering: 'pk' }
	}
};
const link = 'https://example.org/api/scripts/?latest=true';
const ask = (query: Partial<ScriptQuery>): ScriptQuery => ({ ...EMPTY_SCRIPT_QUERY, ...query });
const asked = (query: Partial<ScriptQuery>, page = 1) =>
	Object.fromEntries(new URL(connectorSearchUrl(link, search, ask(query), page)).searchParams);

describe('connectorSearchUrl', () => {
	it('adds the page and the order to the link, and only what was asked', () => {
		expect(asked({})).toEqual({ latest: 'true', ordering: '-score', page: '1' });
	});

	it('asks for every filter the site has', () => {
		const query = ask({
			term: ' harvest  moon ',
			sort: 'newest',
			type: 'Teensyville',
			include: ['imp', 'chef'],
			exclude: ['drunk'],
			author: 'Ana',
			oneDemon: true,
			officialOnly: true
		});
		expect(asked(query, 4)).toEqual({
			latest: 'true',
			script_type: 'Teensyville',
			mono_demon: 'true',
			include_homebrew: 'false',
			include_hybrid: 'false',
			ordering: '-pk',
			search: 'harvest moon',
			author: 'Ana',
			include: 'chef,imp',
			exclude: 'drunk',
			page: '4'
		});
	});

	it('never asks another site, whatever is typed', () => {
		const url = new URL(
			connectorSearchUrl(link, search, ask({ term: '&latest=false#@evil.org/../' }), 1)
		);
		expect(url.origin + url.pathname).toBe('https://example.org/api/scripts/');
		expect(url.searchParams.get('latest')).toBe('true');
	});
});

describe('leftToFilter', () => {
	const query = ask({ type: 'Full', author: 'Ana', include: ['imp'], oneDemon: true });

	it('leaves nothing when the site can be asked for all of it', () => {
		expect(leftToFilter(search, query)).toEqual({});
	});

	it('leaves what the site has no word for', () => {
		expect(leftToFilter({ page: 'page', words: 'q' }, query)).toEqual({
			type: 'Full',
			author: 'Ana',
			include: ['imp'],
			exclude: [],
			oneDemon: true,
			officialOnly: false
		});
	});
});

describe('readConnectorSearch and readConnectorFields', () => {
	it('keep what they know and drop the rest', () => {
		expect(readConnectorSearch({ ...search, extra: 1 })).toEqual({ ok: true, value: search });
		const fields = { list: 'results', page: 'https://example.org/{id}' };
		expect(readConnectorFields({ ...fields, extra: 1 })).toEqual({ ok: true, value: fields });
	});

	it.each([
		['search', readConnectorSearch('page')],
		['search.page', readConnectorSearch({ words: 'q' })],
		['search.words', readConnectorSearch({ page: 'p' })],
		['search.author', readConnectorSearch({ ...search, author: 'a&b' })],
		['search.choices', readConnectorSearch({ ...search, choices: [] })],
		['search.choices.votes', readConnectorSearch({ ...search, choices: { votes: {} } })],
		['search.choices.full', readConnectorSearch({ ...search, choices: { full: { a: 1 } } })],
		['fields', readConnectorFields(null)],
		['fields.list', readConnectorFields({ list: 'a b' })],
		['fields.page', readConnectorFields({ page: 'http://example.org/{id}' })]
	])('say %s is wrong', (where, read) => {
		expect(read).toMatchObject({ ok: false, where });
	});
});

describe('entryPage', () => {
	it('fills a pattern in, and gives no link with a gap in it', () => {
		const pattern = 'https://example.org/{id}/{version}';
		expect(entryPage(pattern, { id: 7, version: 'a/b' })).toBe('https://example.org/7/a%2Fb');
		expect(entryPage(pattern, { id: 7 })).toBeUndefined();
	});

	it('takes the link a field holds', () => {
		expect(entryPage(undefined, { page: 'https://example.org/a' })).toBe('https://example.org/a');
		expect(entryPage('link', { link: 'https://example.org/b' })).toBe('https://example.org/b');
	});
});

describe('scriptQueryParams', () => {
	it('is read back the same by the Worker', () => {
		const query = ask({ term: 'moon', sort: 'oldest', include: ['imp'], officialOnly: true });
		expect(readScriptQuery(scriptQueryParams(query, 3))).toEqual({ query, page: 3 });
		expect(readScriptQuery(new URLSearchParams('page=0'))).toBeUndefined();
	});
});
