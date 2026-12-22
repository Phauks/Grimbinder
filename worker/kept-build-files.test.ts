import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { appPage } from './app-page.ts';
import { testEnv } from './testing/client.ts';
import { keptBuildFile } from './kept-build-files.ts';
import { BUILD_FILES_PATH, INDEX_KEY, type KeptIndex } from './kept-build-index.ts';

const bucket = (env as unknown as { BUILD_FILES: R2Bucket }).BUILD_FILES;
const OLD = '/_app/immutable/chunks/Old1.js';
const NEW = '/_app/immutable/entry/start.New2.js';
const STYLE = '/_app/immutable/assets/0.New3.css';

let now = Date.now();

beforeEach(async () => {
	// Each test starts past the time an index read is used again.
	vi.useFakeTimers({ now: (now += 60_000), toFake: ['Date'] });
	await bucket.put('packs/old', 'old file');
	await bucket.put('packs/new', 'new filea{}');
	const name = (path: string) => path.slice(BUILD_FILES_PATH.length);
	const index: KeptIndex = [
		{ pack: 'packs/new', files: { [name(NEW)]: [0, 8], [name(STYLE)]: [8, 3] } },
		{ pack: 'packs/old', files: { [name(OLD)]: [0, 8] } }
	];
	await bucket.put(INDEX_KEY, JSON.stringify(index));
	return () => vi.useRealTimers();
});

describe('keptBuildFile', () => {
	it("hands out the old build's files and the new one's, each as its own type", async () => {
		for (const [path, body, type] of [
			[OLD, 'old file', 'text/javascript'],
			[NEW, 'new file', 'text/javascript'],
			[STYLE, 'a{}', 'text/css']
		] as const) {
			const response = (await keptBuildFile(bucket, path))!;
			expect(await response.text()).toBe(body);
			expect(response.headers.get('Content-Type')).toBe(type);
			expect(response.headers.get('Cache-Control')).toContain('immutable');
		}
	});

	it('has nothing for a file no kept build holds, a kind it never keeps, or no bucket', async () => {
		expect(await keptBuildFile(bucket, '/_app/immutable/chunks/None.js')).toBeNull();
		expect(await keptBuildFile(bucket, '/_app/immutable/chunks/constructor')).toBeNull();
		expect(await keptBuildFile(bucket, `${NEW}.map`)).toBeNull();
		expect(await keptBuildFile(undefined, NEW)).toBeNull();
	});

	it('has nothing when the pack is gone or the index is missing', async () => {
		await bucket.delete('packs/old');
		expect(await keptBuildFile(bucket, OLD)).toBeNull();
		await bucket.delete(INDEX_KEY);
		vi.setSystemTime(Date.now() + 5000);
		expect(await keptBuildFile(bucket, NEW)).toBeNull();
	});

	it('is what a version without the file answers with', async () => {
		const url = new URL(NEW, 'https://app.example');
		const assets = { fetch: async () => new Response(null, { status: 404 }) };
		const response = await appPage(
			new Request(url),
			{ ...testEnv, ASSETS: assets as unknown as Fetcher, BUILD_FILES: bucket },
			url
		);
		expect(response.status).toBe(200);
		expect(await response.text()).toBe('new file');
	});
});
