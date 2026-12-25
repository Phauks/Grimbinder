import { describe, expect, it, vi } from 'vitest';
import { MAX_CONNECTOR_BYTES } from './connector-file.ts';
import { fetchConnector } from './connector-fetch.ts';
import { EMPTY_SCRIPT_QUERY } from './script-query.ts';

const script = [{ id: '_meta', name: 'Harvest', author: 'Ana' }, 'outlaw'];

function site(response: Response | Error) {
	return vi.fn(async () => {
		if (response instanceof Error) throw response;
		return response;
	}) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

/** A connector that reads the whole list at `url`. */
const fetchConnectorList = (url: string, fetcher: typeof fetch, agent: string) =>
	fetchConnector({ url }, fetcher, agent);

describe('fetchConnector', () => {
	it('fetches the link without following redirects, then reads its scripts', async () => {
		const fetcher = site(Response.json([script]));
		expect(await fetchConnectorList('https://example.org/list.json', fetcher, 'test')).toEqual({
			ok: true,
			found: { scripts: [{ name: 'Harvest', author: 'Ana', json: script }], hasMore: false }
		});
		expect(fetcher).toHaveBeenCalledWith(
			'https://example.org/list.json',
			expect.objectContaining({ redirect: 'manual' })
		);
	});

	it('never fetches a link a connector may not reach', async () => {
		const fetcher = site(Response.json([script]));
		const read = await fetchConnectorList('http://127.0.0.1/list.json', fetcher, 'test');
		expect(read.ok).toBe(false);
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('refuses a redirect, an error, too much, or something that is not JSON', async () => {
		const link = 'https://example.org/list.json';
		const moved = new Response(null, { status: 302, headers: { Location: 'https://x.org' } });
		expect(await fetchConnectorList(link, site(moved), 'test')).toEqual({
			ok: false,
			problem: 'example.org sent the list somewhere else.'
		});
		expect(await fetchConnectorList(link, site(new Response('', { status: 500 })), 'test')).toEqual(
			{ ok: false, problem: 'example.org answered 500.' }
		);
		const huge = new Response('[' + '1,'.repeat(MAX_CONNECTOR_BYTES / 2) + '1]');
		expect(await fetchConnectorList(link, site(huge), 'test')).toEqual({
			ok: false,
			problem: 'example.org sent too much.'
		});
		expect(await fetchConnectorList(link, site(new Response('<html>')), 'test')).toEqual({
			ok: false,
			problem: 'example.org did not send a list.'
		});
		expect(await fetchConnectorList(link, site(new Error('down')), 'test')).toEqual({
			ok: false,
			problem: 'example.org did not answer.'
		});
	});

	it('asks for one page of a search, and takes a 404 past the first as the end', async () => {
		const file = {
			url: 'https://example.org/api?latest=true',
			search: { page: 'page', words: 'search' }
		};
		const query = { ...EMPTY_SCRIPT_QUERY, term: 'harvest & moon' };
		const fetcher = site(Response.json([script]));
		const first = await fetchConnector(file, fetcher, 'test', { query, page: 1 });
		expect(first).toMatchObject({ ok: true, found: { hasMore: true } });
		expect(fetcher).toHaveBeenCalledWith(
			'https://example.org/api?latest=true&search=harvest+%26+moon&page=1',
			expect.anything()
		);
		const gone = () => site(new Response('', { status: 404 }));
		expect(await fetchConnector(file, gone(), 'test', { query, page: 3 })).toEqual({
			ok: true,
			found: { scripts: [], hasMore: false }
		});
		expect(await fetchConnector(file, gone(), 'test', { query, page: 1 })).toMatchObject({
			ok: false
		});
	});
});
