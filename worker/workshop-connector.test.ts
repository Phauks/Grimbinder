/** Which questions a connector's route passes on to its site, and how often. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConnectorList } from '../src/lib/core/connectors/connector-file.ts';
import { connectorScripts } from './workshop-connector.ts';
import type { WorkshopApi } from './workshop-api.ts';

const script = [{ id: '_meta', name: 'Harvest', author: 'Ana' }, 'imp'];
const listed = { id: 'c', name: 'Lists', reads: 'scripts', url: 'https://example.org/api' };
const searched = { ...listed, search: { page: 'page', words: 'q' } };

/** A Workshop whose one item is this connector. */
const store = (file: unknown) =>
	({
		page: async () => ({ item: { kind: 'connector' } }),
		file: async () => ({ file, version: 1 })
	}) as unknown as WorkshopApi;

const site = vi.fn<(url: string) => Promise<Response>>(async () => Response.json([script]));

/** Asks the route; each test's item id is its own, so no answer kept from another is met. */
function ask(id: string, file: unknown, query = '', mayAsk = async () => true) {
	vi.stubGlobal('fetch', site);
	const target = { id, action: 'connector', version: 1 } as const;
	return connectorScripts(store(file), target, {}, new URLSearchParams(query), mayAsk);
}

afterEach(() => {
	vi.unstubAllGlobals();
	site.mockClear();
});

describe('connectorScripts', () => {
	it('asks the site for the page and words, once for the same question', async () => {
		const first = await ask('searchitem', searched, 'q=harvest&page=2');
		expect((await first.json()) as ConnectorList).toMatchObject({
			version: 1,
			hasMore: true,
			scripts: [{ name: 'Harvest' }]
		});
		expect(site.mock.calls[0][0]).toBe('https://example.org/api?q=harvest&page=2');
		// The same question put another way, and a caller out of asks still gets a kept answer.
		const again = await ask('searchitem', searched, 'page=2&q=%20harvest&x=1', async () => false);
		expect(again.status).toBe(200);
		expect(site).toHaveBeenCalledTimes(1);
	});

	it('refuses a page there can’t be, and a caller who has asked too much', async () => {
		expect((await ask('refuseitem', searched, 'page=-1')).status).toBe(400);
		expect((await ask('refuseitem', searched, '', async () => false)).status).toBe(429);
		expect(site).not.toHaveBeenCalled();
	});

	it('reads a whole list without passing on what was typed', async () => {
		const answer = await ask('listeditem', listed, 'q=secret&page=9');
		expect((await answer.json()) as ConnectorList).toMatchObject({ hasMore: false });
		expect(site.mock.calls[0][0]).toBe('https://example.org/api');
	});

	it('asks for one script’s versions, only of a connector that has them', async () => {
		const versioned = {
			...searched,
			fields: { number: 'n', version: 'v' },
			versions: {
				url: 'https://example.org/versions/{number}',
				list: 'versions',
				script: 'https://example.org/version/{id}'
			}
		};
		site.mockResolvedValueOnce(Response.json({ versions: { '1.0': 3, '1.1': 4 } }));
		const answer = await ask('versioneditem', versioned, 'script=7&q=x');
		expect(await answer.json()).toEqual({ version: 1, versions: ['1.1', '1.0'] });
		expect(site.mock.calls.map(([url]) => url)).toEqual(['https://example.org/versions/7']);
		expect((await ask('versioneditem', versioned, 'script=x')).status).toBe(400);
		expect((await ask('searchitem2', searched, 'script=7')).status).toBe(400);
		expect(site).toHaveBeenCalledTimes(1);
	});
});
