import { describe, expect, it } from 'vitest';
import { appPage } from './app-page.ts';
import { testEnv } from './testing/client.ts';

/** The static files: only the app's page. */
const assets = {
	fetch: async (request: Request) =>
		new URL(request.url).pathname === '/'
			? new Response('the page', { headers: { 'Content-Type': 'text/html' } })
			: new Response(null, { status: 404 })
} as unknown as Fetcher;

function ask(path: string): Promise<Response> {
	const url = new URL(path, 'https://app.example');
	return appPage(new Request(url), { ...testEnv, ASSETS: assets }, url);
}

describe('appPage', () => {
	it("answers any route with the app's page", async () => {
		for (const path of ['/join/ABCD', '/u/sam.jones', '/no-such-page']) {
			const response = await ask(path);
			expect(response.status).toBe(200);
			expect(await response.text()).toBe('the page');
		}
	});

	it('answers a build file that is not here with a 404 no browser keeps', async () => {
		const response = await ask('/_app/immutable/chunks/AbCd1234.js');
		expect(response.status).toBe(404);
		expect(response.headers.get('Cache-Control')).toBe('no-store');
		expect(await response.text()).not.toBe('the page');
	});
});
