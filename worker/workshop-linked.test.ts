/** Which scripts our server fetches from Google Drive for a collection. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkshopApi } from './workshop-api.ts';
import { linkedScript } from './workshop-linked.ts';

const script = [{ id: '_meta', name: 'Contempt' }, 'imp'];
const drive = (id: string) => `https://drive.google.com/file/d/${id}/view`;

/** A Workshop whose one item is a collection that links to these. */
const store = (links: string[], kind = 'bundle') =>
	({
		page: async () => ({ item: { kind } }),
		file: async () => ({
			version: 1,
			file: {
				id: 'c',
				name: 'Scripts',
				items: [],
				scripts: links.map((link, n) => ({ name: `Script ${n}`, link }))
			}
		})
	}) as unknown as WorkshopApi;

const site = vi.fn<(url: URL) => Promise<Response>>(async () => Response.json(script));

function ask(shop: WorkshopApi, place: string, mayAsk = async () => true) {
	vi.stubGlobal('fetch', site);
	const target = { id: 'collection', action: 'linked', version: 1 } as const;
	return linkedScript(shop, target, {}, new URLSearchParams({ script: place }), mayAsk);
}

afterEach(() => {
	vi.unstubAllGlobals();
	site.mockClear();
});

describe('linkedScript', () => {
	it('fetches the file the collection names, once for the same file', async () => {
		const shop = store(['https://example.org/1', drive('contemptfile')]);
		expect(await (await ask(shop, '1')).json()).toEqual(script);
		expect(site.mock.calls.map(([url]) => new URL(url).searchParams.get('id'))).toEqual([
			'contemptfile'
		]);
		// A caller out of asks still gets a kept answer.
		expect((await ask(shop, '1', async () => false)).status).toBe(200);
		expect(site).toHaveBeenCalledTimes(1);
	});

	it('asks no other site, and nothing for an item that is no collection', async () => {
		const shop = store(['https://example.org/1', drive('refusedfile')]);
		for (const place of ['0', '2', '-1', '', 'https://example.org/1']) {
			expect((await ask(shop, place)).status).toBe(400);
		}
		expect((await ask(store([drive('refusedfile')], 'connector'), '0')).status).toBe(404);
		expect((await ask(shop, '1', async () => false)).status).toBe(429);
		expect(site).not.toHaveBeenCalled();
	});

	it('says so when Drive gives a sign-in page, and keeps nothing', async () => {
		site.mockImplementation(async () => new Response('<!DOCTYPE html><html>Sign in</html>'));
		const shop = store([drive('privatefile')]);
		expect((await ask(shop, '0')).status).toBe(502);
		site.mockImplementation(async () => Response.json(script));
		expect((await ask(shop, '0')).status).toBe(200);
	});
});
