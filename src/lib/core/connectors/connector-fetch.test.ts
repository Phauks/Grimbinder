import { describe, expect, it, vi } from 'vitest';
import { MAX_CONNECTOR_BYTES } from './connector-file.ts';
import { fetchConnectorList } from './connector-fetch.ts';

const script = [{ id: '_meta', name: 'Harvest', author: 'Ana' }, 'imp'];

function site(response: Response | Error) {
	return vi.fn(async () => {
		if (response instanceof Error) throw response;
		return response;
	}) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe('fetchConnectorList', () => {
	it('fetches the link without following redirects, then reads its scripts', async () => {
		const fetcher = site(Response.json([script]));
		expect(await fetchConnectorList('https://example.org/list.json', fetcher, 'test')).toEqual({
			ok: true,
			scripts: [{ name: 'Harvest', author: 'Ana', json: script }]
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
});
