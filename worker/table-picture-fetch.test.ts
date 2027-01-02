/** Which pictures our server fetches for an imported table, and for whom. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	FETCHED_PICTURE_API,
	MAX_FETCHED_BYTES
} from '../src/lib/core/tabletop-simulator/fetched-pictures.ts';
import { handlePictureFetch, type PictureFetchEnv } from './table-picture-fetch.ts';
import { signedIn, testEnv, type Device } from './testing/client.ts';

const LINK = 'https://files.timwi.de/wire.png';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const site = vi.fn<(link: string, init: RequestInit) => Promise<Response>>();
let limit = true;
const env = () =>
	({
		...testEnv,
		SHARE_LIMITS: undefined,
		PICTURE_FETCHES: { limit: async () => ({ success: limit }) }
	}) as unknown as PictureFetchEnv;

/** Asks as a device does, with its cookies. */
async function ask(
	device: Device | undefined,
	body: unknown,
	headers: Record<string, string> = {}
) {
	const url = new URL(FETCHED_PICTURE_API, 'https://app.example');
	const request = new Request(url, {
		method: 'POST',
		headers: {
			Origin: url.origin,
			'Content-Type': 'application/json',
			...(device ? { Cookie: device.cookie } : {}),
			...headers
		},
		body: JSON.stringify(body)
	});
	return (await handlePictureFetch(request, env(), url))!;
}

beforeEach(() => {
	limit = true;
	site.mockImplementation(async () => new Response(PNG));
	vi.stubGlobal('fetch', site);
});
afterEach(() => {
	vi.unstubAllGlobals();
	site.mockReset();
});

describe('a picture fetched for an imported table', () => {
	it('comes through whole, as a picture and nothing else, with nothing said of who asked', async () => {
		const ann = await signedIn('fetch-one@example.com');
		site.mockImplementation(
			async () =>
				new Response(
					new ReadableStream({
						start(out) {
							// Its mark comes in two pieces.
							for (const part of [PNG.slice(0, 3), PNG.slice(3, 9), PNG.slice(9)])
								out.enqueue(part);
							out.close();
						}
					}),
					{ headers: { 'Content-Type': 'text/html', 'Set-Cookie': 'a=b' } }
				)
		);
		const answer = await ask(ann, { link: LINK });
		expect(answer.status).toBe(200);
		expect(Object.fromEntries(answer.headers)).toEqual({
			'cache-control': 'no-store',
			'content-security-policy': "default-src 'none'",
			'content-type': 'image/png',
			'x-content-type-options': 'nosniff'
		});
		expect(new Uint8Array(await answer.arrayBuffer())).toEqual(PNG);
		const [link, init] = site.mock.calls[0];
		expect(link).toBe(LINK);
		expect(Object.keys(init.headers!).sort()).toEqual(['Accept', 'User-Agent']);
	});

	it('is for someone signed in, from our own pages, within the limit', async () => {
		const ann = await signedIn('fetch-two@example.com');
		expect((await ask(undefined, { link: LINK })).status).toBe(401);
		expect((await ask(ann, { link: LINK }, { Origin: 'https://other.example' })).status).toBe(403);
		limit = false;
		expect((await ask(ann, { link: LINK })).status).toBe(429);
		expect(site).not.toHaveBeenCalled();
	});

	it('comes from no site that is not listed, and none a listed one sends us to', async () => {
		const ann = await signedIn('fetch-three@example.com');
		for (const link of ['https://example.com/a.png', 'http://files.timwi.de/a.png', 7, undefined])
			expect((await ask(ann, { link })).status).toBe(400);
		expect(site).not.toHaveBeenCalled();
		site.mockImplementation(
			async () => new Response(null, { status: 302, headers: { Location: 'https://example.com/' } })
		);
		expect((await ask(ann, { link: LINK })).status).toBe(502);
		expect(site).toHaveBeenCalledTimes(1);
		expect(site.mock.calls[0][1].redirect).toBe('manual');
	});

	it('is refused when it is no picture, too large, or not there', async () => {
		const ann = await signedIn('fetch-four@example.com');
		const answers = [
			() => new Response('<!DOCTYPE html><html>Sign in</html>'),
			() => new Response('<svg xmlns="http://www.w3.org/2000/svg"/>'),
			() => new Response(''),
			() => new Response(PNG, { status: 404 }),
			() => new Response(PNG, { headers: { 'Content-Length': String(MAX_FETCHED_BYTES + 1) } })
		];
		for (const answer of answers) {
			site.mockImplementation(async () => answer());
			expect((await ask(ann, { link: LINK })).status).toBe(502);
		}
		site.mockRejectedValue(new Error('no such site'));
		expect((await ask(ann, { link: LINK })).status).toBe(502);
	});

	it('stops one that turns out too large on the way', async () => {
		const ann = await signedIn('fetch-five@example.com');
		const more = new Uint8Array(4_000_000);
		let sent = 0;
		site.mockImplementation(
			async () =>
				new Response(
					new ReadableStream({
						start: (out) => out.enqueue(PNG),
						pull: (out) => void (sent++, out.enqueue(more))
					})
				)
		);
		const answer = await ask(ann, { link: LINK });
		await expect(answer.arrayBuffer()).rejects.toThrow();
		expect(sent).toBeLessThan(12);
	});
});
