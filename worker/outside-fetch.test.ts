import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOutside } from './outside-fetch.ts';

/** Answers each address from `pages`: a string is a page, `{ to }` sends the caller on. */
function site(pages: Record<string, string | { to: string }>) {
	const asked: string[] = [];
	vi.stubGlobal('fetch', async (url: URL) => {
		asked.push(url.href);
		const page = pages[url.href];
		return typeof page === 'string'
			? new Response(page)
			: new Response(null, { status: 302, headers: { Location: page.to } });
	});
	return asked;
}

describe('fetchOutside', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('follows a site to its own other addresses', async () => {
		site({
			'https://scripts.test/1': { to: 'https://www.scripts.test/1' },
			'https://www.scripts.test/1': { to: '/one' },
			'https://www.scripts.test/one': 'here'
		});
		expect(await (await fetchOutside('https://scripts.test/1', {})).text()).toBe('here');
	});

	it('goes to another site only when the caller named it', async () => {
		const pages = {
			'https://docs.test/1': { to: 'https://a.files.test/1' },
			'https://a.files.test/1': 'the file'
		};
		const asked = site(pages);
		await expect(fetchOutside('https://docs.test/1', {})).rejects.toThrow('another site');
		expect(asked).toEqual(['https://docs.test/1']);
		const answer = await fetchOutside('https://docs.test/1', {}, ['files.test']);
		expect(await answer.text()).toBe('the file');
	});

	it('refuses plain http, a look-alike host and a loop', async () => {
		site({
			'https://a.test/http': { to: 'http://a.test/x' },
			'https://a.test/alike': { to: 'https://nota.test/x' },
			'https://a.test/loop': { to: '/loop' }
		});
		await expect(fetchOutside('https://a.test/http', {})).rejects.toThrow();
		await expect(fetchOutside('https://a.test/alike', {})).rejects.toThrow('another site');
		await expect(fetchOutside('https://a.test/loop', {})).rejects.toThrow('circles');
	});
});
